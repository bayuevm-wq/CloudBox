package com.cloudbox.presentation.explorer

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.cloudbox.domain.model.FileItem
import com.cloudbox.domain.model.FileType
import com.cloudbox.domain.repository.FileRepository
import com.cloudbox.domain.usecase.GetFilesUseCase
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import java.io.File
import javax.inject.Inject

@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel
class FileExplorerViewModel @Inject constructor(
    private val repository: FileRepository,
    private val getFilesUseCase: GetFilesUseCase
) : ViewModel() {

    private val _currentPath = MutableStateFlow("")
    val currentPath: StateFlow<String> = _currentPath.asStateFlow()

    private val _searchQuery = MutableStateFlow("")
    val searchQuery: StateFlow<String> = _searchQuery.asStateFlow()

    private val _isRefreshing = MutableStateFlow(false)
    val isRefreshing: StateFlow<Boolean> = _isRefreshing.asStateFlow()

    private val _uiEvent = MutableSharedFlow<FileExplorerEvent>()
    val uiEvent: SharedFlow<FileExplorerEvent> = _uiEvent.asSharedFlow()

    // Dynamically filter and group files based on path and query
    val files: StateFlow<List<FileItem>> = _currentPath
        .flatMapLatest { path ->
            getFilesUseCase(path)
        }
        .combine(_searchQuery) { list, query ->
            if (query.isBlank()) {
                list
            } else {
                list.filter { it.name.contains(query, ignoreCase = true) }
            }
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    init {
        refresh()
    }

    fun refresh() {
        viewModelScope.launch {
            _isRefreshing.value = true
            repository.syncFilesFromServer()
                .onFailure { error ->
                    _uiEvent.emit(FileExplorerEvent.ShowError(error.message ?: "Failed to sync directory"))
                }
            _isRefreshing.value = false
        }
    }

    fun selectFolder(path: String) {
        _currentPath.value = path
        _searchQuery.value = "" // clear search when navigating
    }

    fun navigateUp() {
        val path = _currentPath.value
        if (path.isNotEmpty()) {
            val lastSlash = path.lastIndexOf('/')
            _currentPath.value = if (lastSlash == -1) "" else path.substring(0, lastSlash)
        }
    }

    fun setSearchQuery(query: String) {
        _searchQuery.value = query
    }

    fun uploadFile(localFile: File) {
        viewModelScope.launch {
            _isRefreshing.value = true
            val path = _currentPath.value
            val relativePath = if (path.isEmpty()) localFile.name else "$path/${localFile.name}"
            
            repository.uploadFile(localFile, relativePath)
                .onSuccess {
                    _uiEvent.emit(FileExplorerEvent.ShowSuccess("File uploaded successfully"))
                }
                .onFailure { error ->
                    _uiEvent.emit(FileExplorerEvent.ShowError(error.message ?: "Failed to upload file"))
                }
            _isRefreshing.value = false
        }
    }

    fun deleteFile(file: FileItem) {
        viewModelScope.launch {
            _isRefreshing.value = true
            repository.deleteFile(file.path)
                .onSuccess {
                    _uiEvent.emit(FileExplorerEvent.ShowSuccess("File deleted"))
                }
                .onFailure { error ->
                    _uiEvent.emit(FileExplorerEvent.ShowError(error.message ?: "Failed to delete file"))
                }
            _isRefreshing.value = false
        }
    }

    fun renameFile(file: FileItem, newName: String) {
        viewModelScope.launch {
            _isRefreshing.value = true
            val parentPath = file.path.substringBeforeLast("/", "")
            val newPath = if (parentPath.isEmpty()) newName else "$parentPath/$newName"
            
            repository.renameFile(file.path, newPath)
                .onSuccess {
                    _uiEvent.emit(FileExplorerEvent.ShowSuccess("File renamed successfully"))
                }
                .onFailure { error ->
                    _uiEvent.emit(FileExplorerEvent.ShowError(error.message ?: "Failed to rename file"))
                }
            _isRefreshing.value = false
        }
    }

    fun toggleFavorite(file: FileItem) {
        viewModelScope.launch {
            repository.toggleFavorite(file.id, !file.isStarred)
        }
    }

    fun downloadFile(file: FileItem, destDirectory: File) {
        viewModelScope.launch {
            _isRefreshing.value = true
            val targetFile = File(destDirectory, file.name)
            repository.downloadFile(file.id, targetFile)
                .onSuccess {
                    _uiEvent.emit(FileExplorerEvent.ShowSuccess("Downloaded to: ${targetFile.absolutePath}"))
                }
                .onFailure { error ->
                    _uiEvent.emit(FileExplorerEvent.ShowError(error.message ?: "Failed to download file"))
                }
            _isRefreshing.value = false
        }
    }

    fun restoreVersion(file: FileItem, versionNumber: Int) {
        viewModelScope.launch {
            _isRefreshing.value = true
            repository.restoreVersion(file.id, versionNumber)
                .onSuccess {
                    _uiEvent.emit(FileExplorerEvent.ShowSuccess("Version $versionNumber restored"))
                }
                .onFailure { error ->
                    _uiEvent.emit(FileExplorerEvent.ShowError(error.message ?: "Failed to restore version"))
                }
            _isRefreshing.value = false
        }
    }
}

sealed interface FileExplorerEvent {
    data class ShowSuccess(val message: String) : FileExplorerEvent
    data class ShowError(val message: String) : FileExplorerEvent
}
