package com.cloudbox.presentation.analytics

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.cloudbox.domain.model.FileItem
import com.cloudbox.domain.model.FileType
import com.cloudbox.domain.model.StorageStats
import com.cloudbox.domain.repository.FileRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import javax.inject.Inject

data class FileCategoryStats(
    val categoryName: String,
    val fileCount: Int,
    val totalBytes: Long,
    val colorHex: Long
)

@HiltViewModel
class AnalyticsViewModel @Inject constructor(
    private val repository: FileRepository
) : ViewModel() {

    private val _storageStats = MutableStateFlow<StorageStats?>(null)
    val storageStats: StateFlow<StorageStats?> = _storageStats.asStateFlow()

    private val _isRefreshing = MutableStateFlow(false)
    val isRefreshing: StateFlow<Boolean> = _isRefreshing.asStateFlow()

    // Aggregate category statistics reactively from room file cache
    val categoryStatsList: StateFlow<List<FileCategoryStats>> = repository.getFiles()
        .map { files ->
            val activeFiles = files.filter { !it.isDeleted && it.type == FileType.FILE }
            val categories = mapOf(
                "Documents" to Pair(listOf("pdf", "txt", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "md", "json", "xml", "csv"), 0xFF3B82F6), // Blue
                "Photos & Images" to Pair(listOf("jpg", "jpeg", "png", "gif", "webp", "svg", "bmp"), 0xFF10B981), // Green
                "Music & Audio" to Pair(listOf("mp3", "wav", "ogg", "flac", "m4a"), 0xFFF59E0B), // Yellow
                "Videos & Movies" to Pair(listOf("mp4", "mkv", "avi", "mov", "wmv"), 0xFFEF4444), // Red
                "Archives" to Pair(listOf("zip", "rar", "tar", "gz", "7z"), 0xFF8B5CF6) // Purple
            )

            val aggregated = categories.map { (catName, config) ->
                val (exts, color) = config
                val catFiles = activeFiles.filter { f ->
                    val ext = f.name.split(".").lastOrNull()?.lowercase() ?: ""
                    exts.contains(ext)
                }
                FileCategoryStats(
                    categoryName = catName,
                    fileCount = catFiles.size,
                    totalBytes = catFiles.sumOf { it.size },
                    colorHex = color
                )
            }.toMutableList()

            // Handle "Other" category for files that didn't match any extensions
            val matchedExts = categories.values.flatMap { it.first }
            val otherFiles = activeFiles.filter { f ->
                val ext = f.name.split(".").lastOrNull()?.lowercase() ?: ""
                !matchedExts.contains(ext)
            }
            aggregated.add(
                FileCategoryStats(
                    categoryName = "Others",
                    fileCount = otherFiles.size,
                    totalBytes = otherFiles.sumOf { it.size },
                    colorHex = 0xFF6B7280 // Gray
                )
            )

            aggregated.filter { it.fileCount > 0 || it.totalBytes > 0 }
                .sortedByDescending { it.totalBytes }
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    init {
        refresh()
    }

    fun refresh() {
        viewModelScope.launch {
            _isRefreshing.value = true
            repository.getStorageStats()
                .onSuccess { stats ->
                    _storageStats.value = stats
                }
                .onFailure {
                    // Silently fail if offline, using mock stats in repository
                }
            _isRefreshing.value = false
        }
    }
}
