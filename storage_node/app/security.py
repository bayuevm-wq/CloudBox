from cryptography.hazmat.primitives.ciphers.aead import AESGCM
import logging

logger = logging.getLogger(__name__)

def encrypt_chunk(data: bytes, key: bytes) -> bytes:
    """
    Encrypt data using AESGCM.
    Returns: nonce (12 bytes) + ciphertext_with_tag
    """
    try:
        import os
        aesgcm = AESGCM(key)
        # 12-byte random nonce for AES-GCM
        nonce = os.urandom(12)
        encrypted_data = aesgcm.encrypt(nonce, data, None)
        return nonce + encrypted_data
    except Exception as e:
        logger.error(f"Error encrypting chunk: {e}")
        raise

def decrypt_chunk(encrypted_data: bytes, key: bytes) -> bytes:
    """
    Decrypt data using AESGCM.
    Expects: nonce (12 bytes) + ciphertext_with_tag
    """
    try:
        if len(encrypted_data) < 28: # 12 bytes nonce + min tag size (16 bytes)
            raise ValueError("Encrypted data too short")
        nonce = encrypted_data[:12]
        ciphertext = encrypted_data[12:]
        aesgcm = AESGCM(key)
        return aesgcm.decrypt(nonce, ciphertext, None)
    except Exception as e:
        logger.error(f"Error decrypting chunk: {e}")
        raise
