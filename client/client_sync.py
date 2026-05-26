import os
import sys
import time
import argparse
import logging
import asyncio
import threading
import websockets
import json
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler

from client.client_utils import DropboxClient, SyncState, compute_chunks

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("sync_client")

class LocalFolderHandler(FileSystemEventHandler):
    def __init__(self, loop, sync_agent):
        self.loop = loop
        self.sync_agent = sync_agent

    def on_modified(self, event):
        if event.is_directory:
            return
        # Ignore state file and temp files
        if ".sync_state" in event.src_path or event.src_path.endswith(".tmp"):
            return
        logger.debug(f"Local file modified: {event.src_path}")
        self.loop.call_soon_threadsafe(
            lambda: asyncio.create_task(self.sync_agent.handle_local_change(event.src_path, "MODIFY"))
        )

    def on_created(self, event):
        if event.is_directory:
            return
        if ".sync_state" in event.src_path or event.src_path.endswith(".tmp"):
            return
        logger.debug(f"Local file created: {event.src_path}")
        self.loop.call_soon_threadsafe(
            lambda: asyncio.create_task(self.sync_agent.handle_local_change(event.src_path, "CREATE"))
        )

    def on_deleted(self, event):
        if event.is_directory:
            return
        if ".sync_state" in event.src_path or event.src_path.endswith(".tmp"):
            return
        logger.debug(f"Local file deleted: {event.src_path}")
        self.loop.call_soon_threadsafe(
            lambda: asyncio.create_task(self.sync_agent.handle_local_delete(event.src_path))
        )

    def on_moved(self, event):
        if event.is_directory:
            return
        if ".sync_state" in event.src_path or event.dest_path.endswith(".tmp"):
            return
        logger.info(f"Local file renamed: {event.src_path} -> {event.dest_path}")
        self.loop.call_soon_threadsafe(
            lambda: asyncio.create_task(self.sync_agent.handle_local_rename(event.src_path, event.dest_path))
        )


class SyncAgent:
    def __init__(self, sync_dir: str, server_url: str, ws_url: str):
        self.sync_dir = os.path.abspath(sync_dir)
        os.makedirs(self.sync_dir, exist_ok=True)
        
        self.state_manager = SyncState(os.path.join(self.sync_dir, ".sync_state.json"))
        self.client = DropboxClient(server_url)
        self.ws_url = ws_url
        self.is_running = False
        
        # Debouncing dictionary to avoid redundant uploads for rapid successive writes
        self.debounce_jobs = {}
        # Track paths currently in the process of downloading to avoid watchdog self-triggering
        self.downloading_files = set()

    def get_relative_path(self, absolute_path: str) -> str:
        return os.path.relpath(absolute_path, self.sync_dir).replace("\\", "/")

    async def authenticate(self, username: str, password: str, register: bool = False) -> bool:
        if register:
            logger.info("Registering user...")
            email = f"{username}@example.com"
            success = self.client.register(username, email, password)
        else:
            logger.info("Logging in...")
            success = self.client.login(username, password)
            
        if success:
            logger.info(f"Authenticated successfully as {username} (ID: {self.client.user_id})")
        return success

    async def start(self):
        self.is_running = True
        # 1. Run initial scan & synchronization
        await self.scan_and_sync()

        # 2. Run websocket listener and watchdog in parallel
        loop = asyncio.get_running_loop()
        
        # Start Watchdog observer in a separate background thread
        self.observer = Observer()
        event_handler = LocalFolderHandler(loop, self)
        self.observer.schedule(event_handler, path=self.sync_dir, recursive=True)
        self.observer.start()
        logger.info(f"Started folder watcher on: {self.sync_dir}")

        # Start WebSocket receiver
        await self.ws_listener_loop()

    def stop(self):
        self.is_running = False
        if hasattr(self, 'observer'):
            self.observer.stop()
            self.observer.join()
        logger.info("Sync agent stopped.")

    async def scan_and_sync(self):
        logger.info("Starting initial scan and sync...")
        # Get remote files list
        remote_files = self.client.list_remote_files()
        remote_map = {f["path"]: f for f in remote_files}

        # Scan local directory
        local_files = []
        for root, _, filenames in os.walk(self.sync_dir):
            for f in filenames:
                if f == ".sync_state.json":
                    continue
                full_path = os.path.join(root, f)
                rel_path = self.get_relative_path(full_path)
                local_files.append((full_path, rel_path))

        # 1. Detect local changes (files modified or created offline)
        for local_abs, rel_path in local_files:
            local_mtime = os.path.getmtime(local_abs)
            local_hash, _ = compute_chunks(local_abs)
            state_rec = self.state_manager.get_file(rel_path)

            needs_upload = False
            if not state_rec:
                # File is new locally
                # Check if it exists on remote
                if rel_path in remote_map:
                    # Remote has it, but client has no record.
                    # Handle conflict resolution:
                    remote_ver = remote_map[rel_path]["versions"][0]
                    if remote_ver["file_hash"] != local_hash:
                        await self.handle_conflict(local_abs, rel_path, remote_map[rel_path]["id"])
                    else:
                        # Identical content, just link state
                        self.state_manager.update_file(rel_path, local_hash, remote_ver["version_number"], local_mtime)
                else:
                    needs_upload = True
            else:
                # File exists in state
                # Check if local file changed since last state save
                if abs(state_rec["mtime"] - local_mtime) > 1.0 or state_rec["hash"] != local_hash:
                    # Check if remote also changed since then
                    if rel_path in remote_map:
                        remote_ver = remote_map[rel_path]["versions"][0]
                        if remote_ver["version_number"] > state_rec["version"]:
                            # Conflict! Both changed!
                            await self.handle_conflict(local_abs, rel_path, remote_map[rel_path]["id"])
                        else:
                            needs_upload = True
                    else:
                        # Remote doesn't have it (maybe deleted on remote, or just upload missing)
                        needs_upload = True

            if needs_upload:
                logger.info(f"Local file {rel_path} changed or new. Syncing to server...")
                res = self.client.upload_file(local_abs, rel_path)
                if res:
                    self.state_manager.update_file(rel_path, res["hash"], res["version_number"], os.path.getmtime(local_abs))

        # 2. Detect remote changes (new files on server, deleted files, or updates)
        for rel_path, rf in remote_map.items():
            if rf["is_deleted"]:
                # Soft deleted on server, check if we need to delete locally
                local_abs = os.path.join(self.sync_dir, rel_path)
                if os.path.exists(local_abs):
                    logger.info(f"File {rel_path} was deleted on remote. Deleting locally...")
                    self.downloading_files.add(rel_path)
                    try:
                        os.remove(local_abs)
                        self.state_manager.remove_file(rel_path)
                    finally:
                        self.downloading_files.discard(rel_path)
                continue

            latest_version = rf["versions"][0]
            local_abs = os.path.join(self.sync_dir, rel_path)
            state_rec = self.state_manager.get_file(rel_path)

            needs_download = False
            if not os.path.exists(local_abs):
                # Missing locally, download
                needs_download = True
            elif state_rec:
                if latest_version["version_number"] > state_rec["version"]:
                    needs_download = True
            else:
                # Local exists but no state record, and hashes differed (handled in conflict step above)
                pass

            if needs_download:
                logger.info(f"Remote file {rel_path} is newer (Version {latest_version['version_number']}). Downloading...")
                self.downloading_files.add(rel_path)
                try:
                    success = self.client.download_file(rf["id"], local_abs)
                    if success:
                        self.state_manager.update_file(
                            rel_path, 
                            latest_version["file_hash"], 
                            latest_version["version_number"], 
                            os.path.getmtime(local_abs)
                        )
                finally:
                    self.downloading_files.discard(rel_path)

        # 3. Detect files deleted locally while offline, notify remote
        for rel_path, state_rec in list(self.state_manager.state.items()):
            local_abs = os.path.join(self.sync_dir, rel_path)
            if not os.path.exists(local_abs):
                # File deleted locally
                if rel_path in remote_map and not remote_map[rel_path]["is_deleted"]:
                    logger.info(f"File {rel_path} deleted locally offline. Deleting on remote...")
                    self.client.delete_remote_file(rel_path)
                self.state_manager.remove_file(rel_path)

        logger.info("Initial synchronization completed.")

    async def handle_conflict(self, local_abs: str, rel_path: str, remote_file_id: str):
        """
        Dropbox style conflict resolution:
        Renames local file to copy, downloads remote version as primary.
        """
        timestamp = time.strftime("%Y-%m-%d %H-%M-%S")
        dir_name, file_name = os.path.split(local_abs)
        name_parts = file_name.rsplit(".", 1)
        if len(name_parts) == 2:
            conflict_name = f"{name_parts[0]} (conflict - {timestamp}).{name_parts[1]}"
        else:
            conflict_name = f"{file_name} (conflict - {timestamp})"
            
        conflict_abs = os.path.join(dir_name, conflict_name)
        logger.warning(f"Conflict detected for {rel_path}. Renaming local file to: {conflict_name}")
        
        # Rename local file
        os.rename(local_abs, conflict_abs)
        # Upload conflict copy as a separate file
        conflict_rel = self.get_relative_path(conflict_abs)
        res = self.client.upload_file(conflict_abs, conflict_rel)
        if res:
            self.state_manager.update_file(conflict_rel, res["hash"], res["version_number"], os.path.getmtime(conflict_abs))

        # Now download remote file to the primary path
        self.downloading_files.add(rel_path)
        try:
            success = self.client.download_file(remote_file_id, local_abs)
            if success:
                # Get remote version details
                remote_files = self.client.list_remote_files()
                rf = next((f for f in remote_files if f["id"] == remote_file_id), None)
                if rf:
                    latest = rf["versions"][0]
                    self.state_manager.update_file(rel_path, latest["file_hash"], latest["version_number"], os.path.getmtime(local_abs))
        finally:
            self.downloading_files.discard(rel_path)

    async def ws_listener_loop(self):
        ws_url_full = f"{self.ws_url}/files/sync/ws?token={self.client.token}"
        logger.info("Connecting to WebSocket sync stream...")
        
        while self.is_running:
            try:
                async with websockets.connect(ws_url_full) as ws:
                    logger.info("WebSocket connection established.")
                    while self.is_running:
                        msg_raw = await ws.recv()
                        msg = json.loads(msg_raw)
                        logger.info(f"Sync event received: {msg}")
                        
                        if msg.get("event") == "sync":
                            action = msg["action"]
                            path = msg["path"]
                            
                            # Ignore events initiated by this agent (we check if local version is already up to date)
                            local_abs = os.path.join(self.sync_dir, path)
                            state_rec = self.state_manager.get_file(path)
                            
                            if action == "DELETE":
                                if os.path.exists(local_abs):
                                    logger.info(f"Remote deleted {path}. Deleting local copy...")
                                    self.downloading_files.add(path)
                                    try:
                                        os.remove(local_abs)
                                        self.state_manager.remove_file(path)
                                    finally:
                                        self.downloading_files.discard(path)
                            elif action in ("CREATE", "UPDATE"):
                                remote_ver = msg["version"]
                                remote_hash = msg["file_hash"]
                                
                                # Only pull if we don't have it or have an older version
                                if not state_rec or remote_ver > state_rec["version"]:
                                    # Fetch file_id from listing
                                    remote_list = self.client.list_remote_files()
                                    rf = next((f for f in remote_list if f["path"] == path), None)
                                    if rf:
                                        logger.info(f"Pulling updated file {path} from server (Version {remote_ver})...")
                                        self.downloading_files.add(path)
                                        try:
                                            # Check local conflict before download
                                            if os.path.exists(local_abs) and state_rec and state_rec["hash"] != compute_chunks(local_abs)[0]:
                                                # Both modified! Conflict!
                                                await self.handle_conflict(local_abs, path, rf["id"])
                                            else:
                                                # Regular download
                                                success = self.client.download_file(rf["id"], local_abs)
                                                if success:
                                                    self.state_manager.update_file(path, remote_hash, remote_ver, os.path.getmtime(local_abs))
                                        finally:
                                            self.downloading_files.discard(path)
                                            
            except websockets.exceptions.ConnectionClosed:
                logger.warning("WebSocket connection lost. Retrying in 5 seconds...")
                await asyncio.sleep(5)
            except Exception as e:
                logger.error(f"WebSocket error: {e}. Retrying in 5 seconds...")
                await asyncio.sleep(5)

    async def handle_local_change(self, file_path: str, action_type: str):
        rel_path = self.get_relative_path(file_path)
        
        # Guard against recursive loops when we write files locally during download
        if rel_path in self.downloading_files:
            return

        # Debounce rapid file write triggers (e.g. editor saving)
        if rel_path in self.debounce_jobs:
            self.debounce_jobs[rel_path].cancel()

        async def upload_task():
            # Wait for file to settle down
            await asyncio.sleep(0.5)
            try:
                # Double check file still exists
                if not os.path.exists(file_path):
                    return
                
                # Check if hash actually changed from what is recorded
                local_hash, _ = compute_chunks(file_path)
                state_rec = self.state_manager.get_file(rel_path)
                if state_rec and state_rec["hash"] == local_hash:
                    # Content is identical, skip upload
                    return

                logger.info(f"Local file {rel_path} modification settled. Starting upload...")
                res = self.client.upload_file(file_path, rel_path)
                if res:
                    self.state_manager.update_file(rel_path, res["hash"], res["version_number"], os.path.getmtime(file_path))
            except Exception as e:
                logger.error(f"Error uploading modified file {rel_path}: {e}")
            finally:
                self.debounce_jobs.pop(rel_path, None)

        self.debounce_jobs[rel_path] = asyncio.create_task(upload_task())

    async def handle_local_delete(self, file_path: str):
        rel_path = self.get_relative_path(file_path)
        if rel_path in self.downloading_files:
            return
            
        logger.info(f"Local file {rel_path} deleted. Informing coordinator...")
        self.state_manager.remove_file(rel_path)
        
        # Notify server
        loop = asyncio.get_running_loop()
        await loop.run_in_executor(None, self.client.delete_remote_file, rel_path)

    async def handle_local_rename(self, old_path: str, new_path: str):
        # Treat rename as a delete + upload
        await self.handle_local_delete(old_path)
        await self.handle_local_change(new_path, "CREATE")


async def main():
    parser = argparse.ArgumentParser(description="Mini-Dropbox Real-Time Synchronization Client")
    parser.add_argument("--dir", default="./sync_folder", help="Directory to monitor and sync")
    parser.add_argument("--server", default="http://localhost:8000/api/v1", help="Coordinator Server API URL")
    parser.add_argument("--ws", default="ws://localhost:8000/api/v1", help="Coordinator WebSocket base URL")
    parser.add_argument("--username", required=True, help="Dropbox Username")
    parser.add_argument("--password", required=True, help="Password")
    parser.add_argument("--register", action="store_true", help="Register a new user instead of logging in")
    
    args = parser.parse_args()
    
    agent = SyncAgent(args.dir, args.server, args.ws)
    
    authenticated = await agent.authenticate(args.username, args.password, args.register)
    if not authenticated:
        logger.critical("Authentication failed. Exiting.")
        sys.exit(1)
        
    try:
        await agent.start()
    except KeyboardInterrupt:
        logger.info("Shutdown signal received.")
    finally:
        agent.stop()

if __name__ == "__main__":
    asyncio.run(main())
