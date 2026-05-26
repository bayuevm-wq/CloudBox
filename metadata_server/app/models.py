import uuid
import datetime
from sqlalchemy import Column, String, Integer, BigInteger, Boolean, DateTime, ForeignKey, UniqueConstraint, TypeDecorator
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from metadata_server.app.database import Base

# Helper to support UUIDs on SQLite and Postgres
class GUID(TypeDecorator):
    """Platform-independent GUID type.
    Uses Postgres' UUID type, otherwise String(36).
    """
    impl = String(36)
    cache_ok = True

    def load_dialect_impl(self, dialect):
        if dialect.name == 'postgresql':
            return dialect.type_descriptor(UUID())
        else:
            return dialect.type_descriptor(String(36))

    def process_bind_param(self, value, dialect):
        if value is None:
            return value
        return str(value)

    def process_result_value(self, value, dialect):
        if value is None:
            return value
        return uuid.UUID(value)



class User(Base):
    __tablename__ = "users"

    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    username = Column(String(50), unique=True, index=True, nullable=False)
    email = Column(String(100), unique=True, index=True, nullable=False)
    password_hash = Column(String(100), nullable=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    files = relationship("File", back_populates="owner")
    sync_events = relationship("SyncEvent", back_populates="user")


class File(Base):
    __tablename__ = "files"

    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    user_id = Column(GUID(), ForeignKey("users.id"), nullable=False)
    path = Column(String(500), nullable=False)  # Relative path in user's sync directory
    is_deleted = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)

    owner = relationship("User", back_populates="files")
    versions = relationship("FileVersion", back_populates="file", cascade="all, delete-orphan")
    sync_events = relationship("SyncEvent", back_populates="file", cascade="all, delete-orphan")

    __table_args__ = (UniqueConstraint('user_id', 'path', name='_user_filepath_uc'),)


class FileVersion(Base):
    __tablename__ = "file_versions"

    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    file_id = Column(GUID(), ForeignKey("files.id"), nullable=False)
    version_number = Column(Integer, nullable=False)
    size = Column(BigInteger, nullable=False)
    file_hash = Column(String(64), nullable=False)  # SHA-256 hash of entire file
    created_by = Column(GUID(), ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    file = relationship("File", back_populates="versions")
    file_chunks = relationship("FileChunk", back_populates="version", cascade="all, delete-orphan")


class Chunk(Base):
    __tablename__ = "chunks"

    hash = Column(String(64), primary_key=True, index=True)  # SHA-256 of chunk data
    size = Column(Integer, nullable=False)
    ref_count = Column(Integer, default=0, nullable=False)   # Reference counting for deduplication
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    file_chunks = relationship("FileChunk", back_populates="chunk")
    replicas = relationship("ChunkReplica", back_populates="chunk", cascade="all, delete-orphan")


class FileChunk(Base):
    __tablename__ = "file_chunks"

    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    version_id = Column(GUID(), ForeignKey("file_versions.id"), nullable=False)
    chunk_hash = Column(String(64), ForeignKey("chunks.hash"), nullable=False)
    sequence_number = Column(Integer, nullable=False)  # Order of chunks in file

    version = relationship("FileVersion", back_populates="file_chunks")
    chunk = relationship("Chunk", back_populates="file_chunks")

    __table_args__ = (UniqueConstraint('version_id', 'sequence_number', name='_version_sequence_uc'),)


class StorageNode(Base):
    __tablename__ = "storage_nodes"

    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    name = Column(String(100), unique=True, nullable=False)
    url = Column(String(200), nullable=False)  # Base URL of storage node, e.g., http://localhost:8001
    capacity_bytes = Column(BigInteger, nullable=False)
    used_bytes = Column(BigInteger, default=0, nullable=False)
    is_active = Column(Boolean, default=True)
    last_heartbeat = Column(DateTime, default=datetime.datetime.utcnow)

    replicas = relationship("ChunkReplica", back_populates="node", cascade="all, delete-orphan")


class ChunkReplica(Base):
    __tablename__ = "chunk_replicas"

    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    chunk_hash = Column(String(64), ForeignKey("chunks.hash"), nullable=False)
    node_id = Column(GUID(), ForeignKey("storage_nodes.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    chunk = relationship("Chunk", back_populates="replicas")
    node = relationship("StorageNode", back_populates="replicas")

    __table_args__ = (UniqueConstraint('chunk_hash', 'node_id', name='_chunk_node_uc'),)


class SyncEvent(Base):
    __tablename__ = "sync_events"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(GUID(), ForeignKey("users.id"), nullable=False)
    file_id = Column(GUID(), ForeignKey("files.id"), nullable=False)
    action = Column(String(20), nullable=False)  # CREATE, UPDATE, DELETE, RENAME
    old_path = Column(String(500), nullable=True)
    new_path = Column(String(500), nullable=False)
    version_number = Column(Integer, nullable=False)
    file_hash = Column(String(64), nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    user = relationship("User", back_populates="sync_events")
    file = relationship("File", back_populates="sync_events")
