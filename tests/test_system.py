import os
import shutil
import tempfile
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Setup test environment before imports
os.environ["DATABASE_URL"] = "sqlite:///./test_metadata.db"
os.environ["SECRET_KEY"] = "test-secret-key-123"
os.environ["SHARED_NODE_SECRET"] = "test-shared-node-secret-123"
os.environ["ENCRYPTION_PASSWORD"] = "test-encryption-password"

from metadata_server.app.database import Base, get_db
from metadata_server.app.main import app as meta_app
from storage_node.app.security import encrypt_chunk, decrypt_chunk
from storage_node.app.storage import write_chunk, read_chunk, settings as node_settings
from storage_node.app.main import app as node_app

# Test DB setup
SQLALCHEMY_DATABASE_URL = "sqlite:///./test_metadata.db"
engine = create_engine(SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()

meta_app.dependency_overrides[get_db] = override_get_db

@pytest.fixture(autouse=True, scope="module")
def setup_db():
    # Create tables
    Base.metadata.create_all(bind=engine)
    yield
    # Drop tables & delete test db file
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
    if os.path.exists("./test_metadata.db"):
        try:
            os.remove("./test_metadata.db")
        except PermissionError:
            pass

@pytest.fixture
def temp_storage_dir():
    # Use temporary directory for chunk storage during tests
    old_dir = node_settings.STORAGE_DIR
    temp_dir = tempfile.mkdtemp()
    node_settings.STORAGE_DIR = temp_dir
    os.makedirs(temp_dir, exist_ok=True)
    yield temp_dir
    # Cleanup after test
    shutil.rmtree(temp_dir)
    node_settings.STORAGE_DIR = old_dir


def test_chunk_encryption():
    key = os.urandom(32)
    original_data = b"Hello, this is a secret distributed chunk of data!"
    
    # Encrypt
    encrypted = encrypt_chunk(original_data, key)
    assert encrypted != original_data
    assert len(encrypted) > len(original_data)
    
    # Decrypt
    decrypted = decrypt_chunk(encrypted, key)
    assert decrypted == original_data

def test_auth_flow():
    client = TestClient(meta_app)
    
    # 1. Register User
    register_payload = {
        "username": "testuser",
        "email": "testuser@example.com",
        "password": "securepassword123"
    }
    r = client.post("/api/v1/auth/register", json=register_payload)
    assert r.status_code == 201
    res = r.json()
    assert "access_token" in res
    assert res["username"] == "testuser"
    
    # 2. Login User
    login_payload = {
        "username": "testuser",
        "password": "securepassword123"
    }
    r = client.post("/api/v1/auth/login", json=login_payload)
    assert r.status_code == 200
    res = r.json()
    assert "access_token" in res
    token = res["access_token"]
    
    # Verify protected endpoint access
    headers = {"Authorization": f"Bearer {token}"}
    r = client.get("/api/v1/files/list", headers=headers)
    assert r.status_code == 200
    assert isinstance(r.json(), list)

def test_file_upload_download_and_deduplication(temp_storage_dir):
    meta_client = TestClient(meta_app)
    node_client = TestClient(node_app)
    
    # 1. Register/Login
    r = meta_client.post("/api/v1/auth/register", json={
        "username": "activeuser",
        "email": "activeuser@example.com",
        "password": "activepassword"
    })
    token = r.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    
    # 2. Register Storage Node in Metadata Server
    cluster_token = "cluster-test-token"
    # Generate token
    from jose import jwt
    token_payload = {"sub": "storage-node-test", "role": "storage_node"}
    cluster_token = jwt.encode(token_payload, "test-shared-node-secret-123", algorithm="HS256")
    
    node_register_payload = {
        "name": "storage-node-test",
        "url": "http://localhost:8001",
        "capacity_bytes": 1024 * 1024 * 100
    }
    r = meta_client.post(f"/api/v1/storage/register-node?token={cluster_token}", json=node_register_payload)
    assert r.status_code == 200
    node_id = r.json()["node_id"]
    
    # Inject node_id into test storage node
    import storage_node.app.main as node_main
    node_main.node_id = node_id
    
    # 3. Initialize upload of a file
    chunk1_data = b"First chunk data"
    chunk2_data = b"Second chunk data"
    import hashlib
    h1 = hashlib.sha256(chunk1_data).hexdigest()
    h2 = hashlib.sha256(chunk2_data).hexdigest()
    
    file_sha256 = hashlib.sha256(chunk1_data + chunk2_data).hexdigest()
    
    upload_init_payload = {
        "path": "docs/project.txt",
        "file_hash": file_sha256,
        "size": len(chunk1_data) + len(chunk2_data),
        "chunks": [
            {"hash": h1, "size": len(chunk1_data)},
            {"hash": h2, "size": len(chunk2_data)}
        ]
    }
    
    r = meta_client.post("/api/v1/files/upload/init", json=upload_init_payload, headers=headers)
    assert r.status_code == 200
    res = r.json()
    assert res["status"] == "upload_required"
    assert len(res["chunks"]) == 2
    
    # 4. Upload Chunks to Storage Node
    # Simulate client uploading chunks using the returned upload tickets
    ticket1 = res["chunks"][0]
    ticket2 = res["chunks"][1]
    
    assert ticket1["exists"] is False
    assert ticket2["exists"] is False
    
    # Upload chunk 1
    r_node1 = node_client.post(
        f"/chunks/upload?token={ticket1['token']}&hash={ticket1['hash']}",
        content=chunk1_data
    )
    assert r_node1.status_code == 200
    
    # Upload chunk 2
    r_node2 = node_client.post(
        f"/chunks/upload?token={ticket2['token']}&hash={ticket2['hash']}",
        content=chunk2_data
    )
    assert r_node2.status_code == 200

    # Manually register replicas on the Metadata Server for in-memory testing
    meta_client.post(f"/api/v1/storage/register-replica?chunk_hash={h1}&node_id={node_id}&size={len(chunk1_data)}&token={cluster_token}")
    meta_client.post(f"/api/v1/storage/register-replica?chunk_hash={h2}&node_id={node_id}&size={len(chunk2_data)}&token={cluster_token}")
    
    # 5. Finalize upload
    finalize_payload = {
        "file_id": res["file_id"],
        "version_number": res["version_number"],
        "file_hash": file_sha256,
        "size": len(chunk1_data) + len(chunk2_data),
        "chunks": [h1, h2]
    }
    
    r_finalize = meta_client.post("/api/v1/files/upload/finalize", json=finalize_payload, headers=headers)
    assert r_finalize.status_code == 200
    
    # 6. Verify deduplication
    # Try to upload the EXACT same file again (e.g. from another user)
    # Register user 2
    r_u2 = meta_client.post("/api/v1/auth/register", json={
        "username": "usertwo",
        "email": "usertwo@example.com",
        "password": "passwordtwo"
    })
    token2 = r_u2.json()["access_token"]
    headers2 = {"Authorization": f"Bearer {token2}"}
    
    # Initialize upload of identical file
    r_dedup = meta_client.post("/api/v1/files/upload/init", json=upload_init_payload, headers=headers2)
    assert r_dedup.status_code == 200
    res_dedup = r_dedup.json()
    assert res_dedup["status"] == "deduplicated"
    assert len(res_dedup["chunks"]) == 0
    
    # Check stats - we should see 1 physical copy, but deduplicated_chunks > 0
    r_stats = meta_client.get("/api/v1/storage/stats")
    assert r_stats.status_code == 200
    stats = r_stats.json()
    assert stats["total_chunks"] == 2
    assert stats["deduplicated_chunks"] == 2  # Both chunks are shared!
