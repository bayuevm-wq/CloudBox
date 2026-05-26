import os
import hashlib
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    NODE_NAME: str = os.getenv("NODE_NAME", "storage-node-1")
    NODE_URL: str = os.getenv("NODE_URL", "http://localhost:8001")
    COORDINATOR_URL: str = os.getenv("COORDINATOR_URL", "http://localhost:8000/api/v1")
    
    # Storage Directory
    STORAGE_DIR: str = os.getenv("STORAGE_DIR", "./data/chunks")
    CAPACITY_BYTES: int = int(os.getenv("CAPACITY_BYTES", 1024 * 1024 * 1024 * 5))  # 5 GB
    
    # Shared secret key for JWT verification with coordinator
    SHARED_NODE_SECRET: str = os.getenv("SHARED_NODE_SECRET", "shared-secret-between-meta-and-storage")
    
    # AES-256 Encryption Key for storage at rest
    # We will derive a 32-byte key from the configured encryption password
    ENCRYPTION_PASSWORD: str = os.getenv("ENCRYPTION_PASSWORD", "default-node-encryption-password-change-me")
    
    @property
    def aes_key(self) -> bytes:
        return hashlib.sha256(self.ENCRYPTION_PASSWORD.encode()).digest()

    class Config:
        case_sensitive = True

settings = Settings()
