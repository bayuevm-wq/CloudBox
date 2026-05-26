package com.cloudbox.presentation.dashboard

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.cloudbox.data.database.LocalSyncQueueItem
import com.cloudbox.domain.model.FileItem
import com.cloudbox.domain.model.StorageStats
import com.cloudbox.domain.repository.FileRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class DashboardViewModel @Inject constructor(
    private val repository: FileRepository
) : ViewModel() {

    private val _storageStats = MutableStateFlow<StorageStats?>(null)
    val storageStats: StateFlow<StorageStats?> = _storageStats.asStateFlow()

    private val _isRefreshing = MutableStateFlow(false)
    val isRefreshing: StateFlow<Boolean> = _isRefreshing.asStateFlow()

    private val _syncError = MutableSharedFlow<String>()
    val syncError: SharedFlow<String> = _syncError.asSharedFlow()

    // Observe all files and pick the 5 most recently updated ones
    val recentFiles: StateFlow<List<FileItem>> = repository.getFiles()
        .map { files ->
            files.filter { !it.isDeleted && it.type == com.cloudbox.domain.model.FileType.FILE }
                .sortedByDescending { it.updatedAt }
                .take(5)
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    // Observe sync queue
    val syncQueue: StateFlow<List<LocalSyncQueueItem>> = repository.getSyncQueue()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    init {
        refresh()
    }

    fun refresh() {
        viewModelScope.launch {
            _isRefreshing.value = true
            // Load storage stats
            repository.getStorageStats()
                .onSuccess { stats ->
                    _storageStats.value = stats
                }
                .onFailure {
                    // Fail silently or keep old stats if offline
                }
            
            // Sync files from server
            repository.syncFilesFromServer()
                .onFailure { error ->
                    _syncError.emit(error.message ?: "Failed to sync files from server")
                }
            
            _isRefreshing.value = false
        }
    }

    fun processSyncQueue() {
        viewModelScope.launch {
            _isRefreshing.value = true
            repository.processOfflineQueue()
            refresh()
            _isRefreshing.value = false
        }
    }

    fun toggleFavorite(fileId: String, isStarred: Boolean) {
        viewModelScope.launch {
            repository.toggleFavorite(fileId, isStarred)
        }
    }
}
