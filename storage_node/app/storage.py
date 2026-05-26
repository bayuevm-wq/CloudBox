import os
import shutil
import logging
from storage_node.app.config import settings
from storage_node.app.security import encrypt_chunk, decrypt_chunk

logger = logging.getLogger(__name__)

# Ensure chunk storage directory exists
os.makedirs(settings.STORAGE_DIR, exist_ok=True)

def get_chunk_file_path(chunk_hash: str) -> str:
    # Use subdirectories to avoid performance degradation with thousands of files in a single folder
    # e.g., data/chunks/ab/cd/chunk_hash
    prefix1 = chunk_hash[:2]
    prefix2 = chunk_hash[2:4]
    dir_path = os.path.join(settings.STORAGE_DIR, prefix1, prefix2)
    os.makedirs(dir_path, exist_ok=True)
    return os.path.join(dir_path, chunk_hash)

def write_chunk(chunk_hash: str, raw_data: bytes) -> int:
    """
    Encrypts and writes chunk to disk.
    Returns: size of raw chunk in bytes.
    """
    file_path = get_chunk_file_path(chunk_hash)
    encrypted_data = encrypt_chunk(raw_data, settings.aes_key)
    
    with open(file_path, "wb") as f:
        f.write(encrypted_data)
        
    logger.info(f"Chunk {chunk_hash} encrypted and written to disk. Raw size: {len(raw_data)}, Encrypted size: {len(encrypted_data)}")
    return len(raw_data)

def read_chunk(chunk_hash: str) -> bytes:
    """
    Reads from disk, decrypts, and returns raw chunk bytes.
    """
    file_path = get_chunk_file_path(chunk_hash)
    if not os.path.exists(file_path):
        raise FileNotFoundError(f"Chunk {chunk_hash} not found on node")
        
    with open(file_path, "rb") as f:
        encrypted_data = f.read()
        
    return decrypt_chunk(encrypted_data, settings.aes_key)

def delete_chunk(chunk_hash: str):
    file_path = get_chunk_file_path(chunk_hash)
    if os.path.exists(file_path):
        os.remove(file_path)
        logger.info(f"Chunk {chunk_hash} deleted from disk")

def get_used_space() -> int:
    """
    Traverse storage directory to compute total physical space used by encrypted chunks.
    """
    total_size = 0
    for dirpath, _, filenames in os.walk(settings.STORAGE_DIR):
        for f in filenames:
            fp = os.path.join(dirpath, f)
            # Skip symlinks
            if not os.path.islink(fp):
                total_size += os.path.getsize(fp)
    return total_size
