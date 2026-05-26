package com.cloudbox.domain.usecase

import com.cloudbox.domain.model.FileItem
import com.cloudbox.domain.model.FileType
import com.cloudbox.domain.repository.FileRepository
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import javax.inject.Inject

class GetFilesUseCase @Inject constructor(
    private val repository: FileRepository
) {
    /**
     * Group flat files list hierarchically based on current folder path.
     * E.g. for currentPath = "documents", returns files in "documents/" and groups nested subfolders.
     */
    operator fun invoke(currentPath: String): Flow<List<FileItem>> {
        return repository.getFiles().map { list ->
            val prefix = if (currentPath.isEmpty()) "" else "$currentPath/"
            val itemsMap = mutableMapOf<String, FileItem>()
            
            list.forEach { file ->
                if (!file.path.startsWith(prefix)) return@forEach
                val relativePath = file.path.substring(prefix.length)
                if (relativePath.isEmpty()) return@forEach
                
                val parts = relativePath.split("/")
                if (parts.size == 1) {
                    // Direct file in this folder
                    if (parts[0] != ".placeholder") {
                        itemsMap[parts[0]] = file.copy(name = parts[0], type = FileType.FILE)
                    }
                } else {
                    // Subfolder path
                    val folderName = parts[0]
                    val folderPath = prefix + folderName
                    if (!itemsMap.containsKey(folderName)) {
                        itemsMap[folderName] = FileItem(
                            id = "folder-$folderName",
                            path = folderPath,
                            size = 0,
                            fileHash = "",
                            versionNumber = 1,
                            isDeleted = false,
                            createdAt = file.createdAt,
                            updatedAt = file.updatedAt,
                            name = folderName,
                            type = FileType.FOLDER
                        )
                    }
                }
            }
            itemsMap.values.toList().sortedWith(compareBy({ it.type }, { it.name }))
        }
    }
}
