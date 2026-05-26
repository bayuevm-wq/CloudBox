import os
import json
import hashlib
import requests
import logging
from typing import List, Tuple, Dict, Optional

logger = logging.getLogger(__name__)

CHUNK_SIZE = 1024 * 1024  # 1 MB chunk size

class SyncState:
    def __init__(self, state_file_path: str):
        self.state_file_path = state_file_path
        self.state = self.load_state()

    def load_state(self) -> Dict[str, dict]:
        if os.path.exists(self.state_file_path):
            try:
                with open(self.state_file_path, "r") as f:
                    return json.load(f)
            except Exception as e:
                logger.error(f"Error loading state file: {e}")
                return {}
        return {}

    def save_state(self):
        try:
            with open(self.state_file_path, "w") as f:
                json.dump(self.state, f, indent=2)
        except Exception as e:
            logger.error(f"Failed to save state file: {e}")

    def update_file(self, rel_path: str, file_hash: str, version: int, mtime: float):
        self.state[rel_path] = {
            "hash": file_hash,
            "version": version,
            "mtime": mtime
        }
        self.save_state()

    def remove_file(self, rel_path: str):
        if rel_path in self.state:
            del self.state[rel_path]
            self.save_state()

    def get_file(self, rel_path: str) -> Optional[dict]:
        return self.state.get(rel_path)


def compute_chunks(filepath: str) -> Tuple[str, List[Tuple[str, bytes]]]:
    """
    Split file into 1MB chunks and return:
    (overall_file_hash, [(chunk_hash, chunk_data), ...])
    """
    chunks = []
    file_sha256 = hashlib.sha256()
    
    with open(filepath, "rb") as f:
        while True:
            data = f.read(CHUNK_SIZE)
            if not data:
                break
            chunk_hash = hashlib.sha256(data).hexdigest()
            chunks.append((chunk_hash, data))
            file_sha256.update(data)
            
    return file_sha256.hexdigest(), chunks


class DropboxClient:
    def __init__(self, base_url: str):
        self.base_url = base_url
        self.session = requests.Session()
        self.token: Optional[str] = None
        self.user_id: Optional[str] = None
        self.username: Optional[str] = None

    def register(self, username: str, email: str, password: str) -> bool:
        url = f"{self.base_url}/auth/register"
        try:
            r = self.session.post(url, json={
                "username": username,
                "email": email,
                "password": password
            })
            if r.status_code == 201:
                res = r.json()
                self.token = res["access_token"]
                self.user_id = res["user_id"]
                self.username = res["username"]
                self.session.headers.update({"Authorization": f"Bearer {self.token}"})
                return True
            else:
                logger.error(f"Registration failed: {r.text}")
                return False
        except Exception as e:
            logger.error(f"Failed to connect for registration: {e}")
            return False

    def login(self, username: str, password: str) -> bool:
        url = f"{self.base_url}/auth/login"
        try:
            r = self.session.post(url, json={
                "username": username,
                "password": password
            })
            if r.status_code == 200:
                res = r.json()
                self.token = res["access_token"]
                self.user_id = res["user_id"]
                self.username = res["username"]
                self.session.headers.update({"Authorization": f"Bearer {self.token}"})
                return True
            else:
                logger.error(f"Login failed: {r.text}")
                return False
        except Exception as e:
            logger.error(f"Failed to connect for login: {e}")
            return False

    def upload_file(self, local_path: str, rel_path: str) -> Optional[dict]:
        """
        Calculates chunks, negotiates upload init, uploads missing chunks, and finalizes.
        """
        if not os.path.exists(local_path):
            logger.warning(f"File {local_path} does not exist. Skipping upload.")
            return None

        # Normalize relative path to forward slashes for cross-platform compatibility
        rel_path = rel_path.replace("\\", "/")
        size = os.path.getsize(local_path)
        file_hash, chunks = compute_chunks(local_path)

        # 1. Initialize upload
        init_payload = {
            "path": rel_path,
            "file_hash": file_hash,
            "size": size,
            "chunks": [{"hash": ch, "size": len(cd)} for ch, cd in chunks]
        }
        
        logger.info(f"Initializing upload for {rel_path} (size: {size} bytes, chunks: {len(chunks)})")
        r = self.session.post(f"{self.base_url}/files/upload/init", json=init_payload)
        if r.status_code != 200:
            logger.error(f"Failed to initialize upload: {r.text}")
            return None

        init_res = r.json()
        file_id = init_res["file_id"]
        version_num = init_res["version_number"]

        if init_res["status"] == "deduplicated":
            logger.info(f"File {rel_path} was fully deduplicated on the server! Upload complete.")
            return {"file_id": file_id, "version_number": version_num, "hash": file_hash}

        # 2. Upload missing chunks
        # Map chunks for quick lookup by hash
        chunks_map = {ch: cd for ch, cd in chunks}
        
        for ticket in init_res["chunks"]:
            chunk_hash = ticket["hash"]
            if ticket["exists"]:
                logger.info(f"Chunk {chunk_hash[:10]} already exists on server.")
                continue

            # Upload raw binary data to storage node
            upload_url = ticket["upload_url"]
            token = ticket["token"]
            chunk_data = chunks_map[chunk_hash]

            logger.info(f"Uploading chunk {chunk_hash[:10]} to {upload_url}...")
            # Note: We send raw binary chunk in body, and pass credentials in query
            res_upload = requests.post(
                f"{upload_url}?token={token}&hash={chunk_hash}",
                data=chunk_data
            )
            if res_upload.status_code != 200:
                logger.error(f"Failed to upload chunk {chunk_hash[:10]}: {res_upload.text}")
                return None

        # 3. Finalize upload
        finalize_payload = {
            "file_id": file_id,
            "version_number": version_num,
            "file_hash": file_hash,
            "size": size,
            "chunks": [ch for ch, _ in chunks]
        }
        
        r_finalize = self.session.post(f"{self.base_url}/files/upload/finalize", json=finalize_payload)
        if r_finalize.status_code == 200:
            logger.info(f"Successfully finalized upload for {rel_path} (Version: {version_num})")
            return {"file_id": file_id, "version_number": version_num, "hash": file_hash}
        else:
            logger.error(f"Failed to finalize upload: {r_finalize.text}")
            return None

    def download_file(self, file_id: str, dest_path: str) -> bool:
        """
        Initializes download, downloads chunks in parallel (or sequentially), and reconstructs.
        """
        logger.info(f"Initializing download for file ID: {file_id}...")
        r = self.session.get(f"{self.base_url}/files/download/init/{file_id}")
        if r.status_code != 200:
            logger.error(f"Failed to initialize download: {r.text}")
            return False

        init_res = r.json()
        tickets = init_res["chunks"]
        expected_hash = init_res["file_hash"]

        # Ensure directory exists
        os.makedirs(os.path.dirname(dest_path), exist_ok=True)

        # Download chunks and store them in memory or temporary files
        assembled_chunks = [None] * len(tickets)

        # Download chunks (sequentially here for simplicity, but could be done in threadpool)
        for ticket in tickets:
            seq = ticket["sequence_number"]
            url = ticket["download_url"]
            token = ticket["token"]
            chunk_hash = ticket["hash"]

            logger.info(f"Downloading chunk {seq+1}/{len(tickets)} ({chunk_hash[:10]})")
            r_chunk = requests.get(f"{url}?token={token}")
            if r_chunk.status_code != 200:
                logger.error(f"Failed to download chunk {chunk_hash[:10]}: {r_chunk.text}")
                return False

            assembled_chunks[seq] = r_chunk.content

        # Reassemble file
        file_sha256 = hashlib.sha256()
        with open(dest_path, "wb") as f:
            for chunk_data in assembled_chunks:
                f.write(chunk_data)
                file_sha256.update(chunk_data)

        actual_hash = file_sha256.hexdigest()
        if actual_hash != expected_hash:
            logger.error(f"Reassembled file hash mismatch! Expected {expected_hash}, got {actual_hash}")
            if os.path.exists(dest_path):
                os.remove(dest_path)
            return False

        logger.info(f"File downloaded successfully to {dest_path}")
        return True

    def delete_remote_file(self, rel_path: str) -> bool:
        rel_path = rel_path.replace("\\", "/")
        r = self.session.post(f"{self.base_url}/files/delete?path={rel_path}")
        return r.status_code == 200

    def list_remote_files(self) -> List[dict]:
        r = self.session.get(f"{self.base_url}/files/list")
        if r.status_code == 200:
            return r.json()
        return []
