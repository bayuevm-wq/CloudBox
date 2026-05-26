package com.cloudbox.presentation.explorer

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.cloudbox.domain.model.FileItem
import com.cloudbox.domain.model.FileType
import com.cloudbox.presentation.dashboard.formatDate
import com.cloudbox.presentation.dashboard.formatFileSize
import com.cloudbox.presentation.dashboard.getFileIcon
import java.io.File
import java.io.FileOutputStream

@Composable
fun FileExplorerScreen(
    viewModel: FileExplorerViewModel,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val currentPath by viewModel.currentPath.collectAsState()
    val searchQuery by viewModel.searchQuery.collectAsState()
    val files by viewModel.files.collectAsState()
    val isRefreshing by viewModel.isRefreshing.collectAsState()

    var selectedFileForActions by remember { mutableStateOf<FileItem?>(null) }
    var showRenameDialog by remember { mutableStateOf<FileItem?>(null) }
    var showDeleteConfirmDialog by remember { mutableStateOf<FileItem?>(null) }
    var showUploadSourceDialog by remember { mutableStateOf(false) }

    val snackbarHostState = remember { SnackbarHostState() }

    // Launcher for standard Android file picker
    val filePickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent()
    ) { uri: Uri? ->
        uri?.let {
            // Copy uri content to temporary local file to upload
            try {
                val inputStream = context.contentResolver.openInputStream(uri)
                val fileName = getFileNameFromUri(context, uri) ?: "upload_${System.currentTimeMillis()}"
                val tempFile = File(context.cacheDir, fileName)
                tempFile.createNewFile()
                
                inputStream?.use { input ->
                    FileOutputStream(tempFile).use { output ->
                        input.copyTo(output)
                    }
                }
                viewModel.uploadFile(tempFile)
            } catch (e: Exception) {
                // Handle error
            }
        }
    }

    LaunchedEffect(key1 = true) {
        viewModel.uiEvent.collect { event ->
            when (event) {
                is FileExplorerEvent.ShowSuccess -> snackbarHostState.showSnackbar(event.message)
                is FileExplorerEvent.ShowError -> snackbarHostState.showSnackbar(event.message)
            }
        }
    }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
        floatingActionButton = {
            FloatingActionButton(
                onClick = { showUploadSourceDialog = true },
                containerColor = MaterialTheme.colorScheme.primary,
                contentColor = MaterialTheme.colorScheme.onPrimary,
                shape = CircleShape
            ) {
                Icon(Icons.Default.Add, contentDescription = "Add Item")
            }
        },
        modifier = modifier.fillMaxSize()
    ) { paddingValues ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .background(MaterialTheme.colorScheme.background)
        ) {
            Column(modifier = Modifier.fillMaxSize()) {
                // Search Bar
                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = { viewModel.setSearchQuery(it) },
                    placeholder = { Text("Search files & folders...") },
                    leadingIcon = { Icon(Icons.Default.Search, "Search") },
                    trailingIcon = {
                        if (searchQuery.isNotEmpty()) {
                            IconButton(onClick = { viewModel.setSearchQuery("") }) {
                                Icon(Icons.Default.Close, "Clear")
                            }
                        }
                    },
                    shape = RoundedCornerShape(16.dp),
                    singleLine = true,
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedContainerColor = MaterialTheme.colorScheme.surface,
                        unfocusedContainerColor = MaterialTheme.colorScheme.surface,
                        focusedBorderColor = MaterialTheme.colorScheme.primary,
                        unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f)
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 12.dp)
                )

                // Breadcrumb Navigation
                Breadcrumbs(
                    currentPath = currentPath,
                    onBreadcrumbClick = { path -> viewModel.selectFolder(path) }
                )

                // Main Folder Listing
                if (files.isEmpty()) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .weight(1f),
                        contentAlignment = Alignment.Center
                    ) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.Center,
                            modifier = Modifier.padding(32.dp)
                        ) {
                            Icon(
                                imageVector = if (searchQuery.isEmpty()) Icons.Default.FolderOpen else Icons.Default.SearchOff,
                                contentDescription = "Empty",
                                tint = MaterialTheme.colorScheme.outline,
                                modifier = Modifier.size(64.dp)
                            )
                            Spacer(modifier = Modifier.height(16.dp))
                            Text(
                                text = if (searchQuery.isEmpty()) "This folder is empty" else "No matching files found",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onBackground
                            )
                            Text(
                                text = if (searchQuery.isEmpty()) "Tap the + button to upload files" else "Try searching with a different filename",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.outline,
                                modifier = Modifier.padding(top = 4.dp)
                            )
                        }
                    }
                } else {
                    LazyColumn(
                        modifier = Modifier
                            .fillMaxWidth()
                            .weight(1f)
                            .padding(horizontal = 16.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        items(files, key = { it.id }) { file ->
                            FileListItemRow(
                                file = file,
                                onClick = {
                                    if (file.type == FileType.FOLDER) {
                                        viewModel.selectFolder(file.path)
                                    } else {
                                        selectedFileForActions = file
                                    }
                                },
                                onActionClick = {
                                    selectedFileForActions = file
                                }
                            )
                        }
                    }
                }
            }

            if (isRefreshing) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(Color.Black.copy(alpha = 0.08f)),
                    contentAlignment = Alignment.Center
                ) {
                    CircularProgressIndicator()
                }
            }
        }
    }

    // Action Bottom Sheet
    selectedFileForActions?.let { file ->
        FileActionsBottomSheet(
            file = file,
            onDismiss = { selectedFileForActions = null },
            onStarToggle = {
                viewModel.toggleFavorite(file)
                selectedFileForActions = selectedFileForActions?.copy(isStarred = !file.isStarred)
            },
            onRenameClick = {
                showRenameDialog = file
                selectedFileForActions = null
            },
            onDeleteClick = {
                showDeleteConfirmDialog = file
                selectedFileForActions = null
            },
            onDownloadClick = {
                viewModel.downloadFile(file, context.cacheDir)
                selectedFileForActions = null
            },
            onRestoreVersion = { ver ->
                viewModel.restoreVersion(file, ver)
                selectedFileForActions = null
            }
        )
    }

    // Rename Dialog
    showRenameDialog?.let { file ->
        var newName by remember { mutableStateOf(file.name) }
        AlertDialog(
            onDismissRequest = { showRenameDialog = null },
            title = { Text("Rename File") },
            text = {
                Column {
                    Text("Enter new name for the file:", style = MaterialTheme.typography.bodyMedium)
                    Spacer(modifier = Modifier.height(8.dp))
                    OutlinedTextField(
                        value = newName,
                        onValueChange = { newName = it },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        if (newName.isNotBlank() && newName != file.name) {
                            viewModel.renameFile(file, newName)
                        }
                        showRenameDialog = null
                    }
                ) {
                    Text("Rename")
                }
            },
            dismissButton = {
                TextButton(onClick = { showRenameDialog = null }) {
                    Text("Cancel")
                }
            }
        )
    }

    // Delete Confirm Dialog
    showDeleteConfirmDialog?.let { file ->
        AlertDialog(
            onDismissRequest = { showDeleteConfirmDialog = null },
            title = { Text("Delete File") },
            text = { Text("Are you sure you want to delete '${file.name}'? This will remove the file from all synchronized devices.") },
            confirmButton = {
                Button(
                    onClick = {
                        viewModel.deleteFile(file)
                        showDeleteConfirmDialog = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error)
                ) {
                    Text("Delete")
                }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteConfirmDialog = null }) {
                    Text("Cancel")
                }
            }
        )
    }

    // Upload Options dialog
    if (showUploadSourceDialog) {
        AlertDialog(
            onDismissRequest = { showUploadSourceDialog = false },
            title = { Text("Upload File") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Choose upload mode:", modifier = Modifier.padding(bottom = 8.dp))
                    
                    // Device Picker
                    Card(
                        onClick = {
                            filePickerLauncher.launch("*/*")
                            showUploadSourceDialog = false
                        },
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(16.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(Icons.Default.PhoneAndroid, "Local")
                            Spacer(modifier = Modifier.width(16.dp))
                            Column {
                                Text("Choose File", fontWeight = FontWeight.Bold)
                                Text("Select from device storage", style = MaterialTheme.typography.labelSmall)
                            }
                        }
                    }

                    // Simulated Camera Backup
                    Card(
                        onClick = {
                            // Create mock camera image file
                            try {
                                val filename = "photo_${System.currentTimeMillis() / 1000}.jpg"
                                val mockFile = File(context.cacheDir, filename)
                                mockFile.writeText("Simulated JPEG Camera Binary Data - " + Math.random().toString())
                                viewModel.uploadFile(mockFile)
                            } catch (e: Exception) {
                                // Ignore
                            }
                            showUploadSourceDialog = false
                        },
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(16.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(Icons.Default.CameraAlt, "Camera")
                            Spacer(modifier = Modifier.width(16.dp))
                            Column {
                                Text("Simulate Photo Upload", fontWeight = FontWeight.Bold)
                                Text("Instantly triggers chunked upload pipeline", style = MaterialTheme.typography.labelSmall)
                            }
                        }
                    }
                }
            },
            confirmButton = {},
            dismissButton = {
                TextButton(onClick = { showUploadSourceDialog = false }) {
                    Text("Cancel")
                }
            }
        )
    }
}

@Composable
fun Breadcrumbs(
    currentPath: String,
    onBreadcrumbClick: (String) -> Unit
) {
    val items = remember(currentPath) {
        val list = mutableListOf<Pair<String, String>>()
        list.add(Pair("Home", ""))
        if (currentPath.isNotEmpty()) {
            val parts = currentPath.split("/")
            var runningPath = ""
            parts.forEach { part ->
                if (part.isNotEmpty()) {
                    runningPath = if (runningPath.isEmpty()) part else "$runningPath/$part"
                    list.add(Pair(part, runningPath))
                }
            }
        }
        list
    }

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        items.forEachIndexed { index, pair ->
            Text(
                text = pair.first,
                fontSize = 14.sp,
                fontWeight = if (index == items.lastIndex) FontWeight.Bold else FontWeight.Normal,
                color = if (index == items.lastIndex) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline,
                modifier = Modifier
                    .clickable { onBreadcrumbClick(pair.second) }
                    .padding(vertical = 4.dp, horizontal = 2.dp)
            )
            if (index < items.lastIndex) {
                Icon(
                    imageVector = Icons.Default.ChevronRight,
                    contentDescription = "separator",
                    tint = MaterialTheme.colorScheme.outline,
                    modifier = Modifier
                        .size(16.dp)
                        .padding(horizontal = 2.dp)
                )
            }
        }
    }
}

@Composable
fun FileListItemRow(
    file: FileItem,
    onClick: () -> Unit,
    onActionClick: () -> Unit
) {
    Card(
        onClick = onClick,
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Icon wrapper
            val icon = if (file.type == FileType.FOLDER) Icons.Default.Folder else getFileIcon(file.name)
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .background(
                        color = if (file.type == FileType.FOLDER)
                            MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.4f)
                        else
                            MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.3f),
                        shape = RoundedCornerShape(8.dp)
                    ),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = file.name,
                    tint = if (file.type == FileType.FOLDER) MaterialTheme.colorScheme.secondary else MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(22.dp)
                )
            }

            // Text info
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = file.name,
                    style = MaterialTheme.typography.bodyMedium,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                
                val detailText = if (file.type == FileType.FOLDER) {
                    "Folder"
                } else {
                    "${formatFileSize(file.size)} • ${formatDate(file.updatedAt)}"
                }
                
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(
                        text = detailText,
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.outline
                    )
                    
                    if (file.type == FileType.FILE) {
                        // Offline copy available badge
                        if (file.isLocalCopyAvailable) {
                            Icon(
                                imageVector = Icons.Default.OfflinePin,
                                contentDescription = "Offline cached",
                                tint = Color(0xFF10B981),
                                modifier = Modifier.size(12.dp)
                            )
                        } else {
                            Icon(
                                imageVector = Icons.Default.CloudQueue,
                                contentDescription = "Cloud only",
                                tint = MaterialTheme.colorScheme.outline.copy(alpha = 0.6f),
                                modifier = Modifier.size(12.dp)
                            )
                        }
                    }
                }
            }

            // Quick actions trigger
            if (file.type == FileType.FILE) {
                IconButton(onClick = onActionClick) {
                    Icon(
                        imageVector = Icons.Default.MoreVert,
                        contentDescription = "Actions",
                        tint = MaterialTheme.colorScheme.outline
                    )
                }
            } else {
                // Chevron for folders
                Icon(
                    imageVector = Icons.Default.ChevronRight,
                    contentDescription = "Enter",
                    tint = MaterialTheme.colorScheme.outline,
                    modifier = Modifier.padding(end = 8.dp)
                )
            }
        }
    }
}

@Composable
fun FileActionsBottomSheet(
    file: FileItem,
    onDismiss: () -> Unit,
    onStarToggle: () -> Unit,
    onRenameClick: () -> Unit,
    onDeleteClick: () -> Unit,
    onDownloadClick: () -> Unit,
    onRestoreVersion: (Int) -> Unit
) {
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(bottom = 36.dp, start = 20.dp, end = 20.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // Header information
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(16.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Box(
                    modifier = Modifier
                        .size(48.dp)
                        .background(
                            MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.3f),
                            RoundedCornerShape(10.dp)
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = getFileIcon(file.name),
                        contentDescription = file.name,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(24.dp)
                    )
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = file.name,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = "Size: ${formatFileSize(file.size)} • Version: ${file.versionNumber}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.outline
                    )
                }
            }

            Divider(color = MaterialTheme.colorScheme.outlineVariant)

            // Grid of Primary Operations
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceEvenly
            ) {
                // Download
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier
                        .clickable { onDownloadClick() }
                        .padding(8.dp)
                ) {
                    Icon(
                        imageVector = if (file.isLocalCopyAvailable) Icons.Default.OfflinePin else Icons.Default.Download,
                        contentDescription = "Download",
                        tint = if (file.isLocalCopyAvailable) Color(0xFF10B981) else MaterialTheme.colorScheme.primary
                    )
                    Text(
                        text = if (file.isLocalCopyAvailable) "Cached" else "Download",
                        fontSize = 11.sp,
                        modifier = Modifier.padding(top = 4.dp)
                    )
                }

                // Favorite
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier
                        .clickable { onStarToggle() }
                        .padding(8.dp)
                ) {
                    Icon(
                        imageVector = if (file.isStarred) Icons.Default.Star else Icons.Default.StarBorder,
                        contentDescription = "Star",
                        tint = if (file.isStarred) Color(0xFFFBBF24) else MaterialTheme.colorScheme.outline
                    )
                    Text(
                        text = if (file.isStarred) "Starred" else "Star",
                        fontSize = 11.sp,
                        modifier = Modifier.padding(top = 4.dp)
                    )
                }

                // Rename
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier
                        .clickable { onRenameClick() }
                        .padding(8.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.Edit,
                        contentDescription = "Rename",
                        tint = MaterialTheme.colorScheme.primary
                    )
                    Text(
                        text = "Rename",
                        fontSize = 11.sp,
                        modifier = Modifier.padding(top = 4.dp)
                    )
                }

                // Delete
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier
                        .clickable { onDeleteClick() }
                        .padding(8.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.Delete,
                        contentDescription = "Delete",
                        tint = MaterialTheme.colorScheme.error
                    )
                    Text(
                        text = "Delete",
                        fontSize = 11.sp,
                        modifier = Modifier.padding(top = 4.dp)
                    )
                }
            }

            Divider(color = MaterialTheme.colorScheme.outlineVariant)

            // Version History Section
            Text(
                text = "Version History",
                style = MaterialTheme.typography.bodyMedium,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurface
            )

            if (file.versions.isEmpty()) {
                Text(
                    text = "No prior versions stored",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.outline
                )
            } else {
                LazyColumn(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = 180.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    items(file.versions.sortedByDescending { it.versionNumber }) { version ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(
                                    if (version.versionNumber == file.versionNumber)
                                        MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.3f)
                                    else
                                        Color.Transparent,
                                    RoundedCornerShape(8.dp)
                                )
                                .padding(8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spaceBetween
                        ) {
                            Column {
                                Text(
                                    text = "Version ${version.versionNumber} ${if (version.versionNumber == file.versionNumber) "(Current)" else ""}",
                                    style = MaterialTheme.typography.bodySmall,
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    text = "${formatFileSize(version.size)} • ${formatDate(version.createdAt)}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.outline
                                )
                            }
                            if (version.versionNumber != file.versionNumber) {
                                TextButton(
                                    onClick = { onRestoreVersion(version.versionNumber) },
                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                                ) {
                                    Text("Restore", fontSize = 12.sp)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

// Utility to fetch display name from content resolver URI
private fun getFileNameFromUri(context: android.content.Context, uri: Uri): String? {
    var result: String? = null
    if (uri.scheme == "content") {
        val cursor = context.contentResolver.query(uri, null, null, null, null)
        try {
            if (cursor != null && cursor.moveToFirst()) {
                val index = cursor.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME)
                if (index >= 0) {
                    result = cursor.getString(index)
                }
            }
        } finally {
            cursor?.close()
        }
    }
    if (result == null) {
        result = uri.path
        val cut = result?.lastIndexOf('/')
        if (cut != null && cut != -1) {
            result = result?.substring(cut + 1)
        }
    }
    return result
}
