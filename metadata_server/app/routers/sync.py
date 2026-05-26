from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Query, status
from sqlalchemy.orm import Session
import logging

from metadata_server.app.database import SessionLocal
from metadata_server.app.auth import verify_access_token
from metadata_server.app.services.sync_service import manager
from metadata_server.app.models import User

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/files/sync", tags=["sync"])

@router.websocket("/ws")
async def websocket_sync_endpoint(websocket: WebSocket, token: str = Query(...)):
    # 1. Authenticate WebSocket connection using query token
    payload = verify_access_token(token)
    if not payload:
        logger.warning("Rejected WebSocket connection: Invalid Token")
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return
        
    user_id = payload.get("sub")
    if not user_id:
        logger.warning("Rejected WebSocket connection: Missing sub claim")
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    # Verify user exists in database
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == user_id).first()
        if not user:
            logger.warning(f"Rejected WebSocket connection: User {user_id} not found")
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return
    finally:
        db.close()

    # 2. Register socket connection
    await manager.connect(user_id, websocket)
    
    # Send a connection confirmation
    await manager.send_personal_message(
        {"event": "connected", "message": "Successfully connected to sync stream"},
        websocket
    )

    # 3. Listen for client messages (e.g., keepalive, sync queries)
    try:
        while True:
            # Wait for any incoming messages from client (typically pings or state messages)
            data = await websocket.receive_text()
            logger.debug(f"Received from WebSocket (user: {user_id}): {data}")
            # Echo or process if needed. For now, keep it simple.
            await websocket.send_json({"event": "ack", "message": "heartbeat received"})
    except WebSocketDisconnect:
        manager.disconnect(user_id, websocket)
    except Exception as e:
        logger.error(f"WebSocket connection error for user {user_id}: {e}")
        manager.disconnect(user_id, websocket)
