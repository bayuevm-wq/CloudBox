package com.cloudbox.presentation

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.viewModels
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import com.cloudbox.presentation.auth.AuthScreen
import com.cloudbox.presentation.auth.AuthViewModel
import com.cloudbox.presentation.dashboard.DashboardScreen
import com.cloudbox.presentation.dashboard.DashboardViewModel
import com.cloudbox.presentation.explorer.FileExplorerScreen
import com.cloudbox.presentation.explorer.FileExplorerViewModel
import com.cloudbox.presentation.analytics.AnalyticsScreen
import com.cloudbox.presentation.analytics.AnalyticsViewModel
import com.cloudbox.presentation.settings.SettingsScreen
import com.cloudbox.presentation.settings.SettingsViewModel
import com.cloudbox.presentation.theme.CloudBoxTheme
import dagger.hilt.android.AndroidEntryPoint

enum class Screen(val title: String, val icon: androidx.compose.ui.graphics.vector.ImageVector) {
    Dashboard("Home", Icons.Default.Home),
    Explorer("Explorer", Icons.Default.Folder),
    Analytics("Analytics", Icons.Default.BarChart),
    Settings("Settings", Icons.Default.Settings)
}

@AndroidEntryPoint
class MainActivity : ComponentActivity() {

    private val authViewModel: AuthViewModel by viewModels()
    private val dashboardViewModel: DashboardViewModel by viewModels()
    private val fileExplorerViewModel: FileExplorerViewModel by viewModels()
    private val analyticsViewModel: AnalyticsViewModel by viewModels()
    private val settingsViewModel: SettingsViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            CloudBoxTheme {
                val sessionUser by authViewModel.sessionUser.collectAsState()

                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background
                ) {
                    if (sessionUser == null) {
                        AuthScreen(viewModel = authViewModel)
                    } else {
                        MainAppShell()
                    }
                }
            }
        }
    }

    @Composable
    fun MainAppShell() {
        var currentScreen by remember { mutableStateOf(Screen.Dashboard) }

        Scaffold(
            bottomBar = {
                NavigationBar(
                    containerColor = MaterialTheme.colorScheme.surface,
                    tonalElevation = 8.dp
                ) {
                    Screen.values().forEach { screen ->
                        NavigationBarItem(
                            icon = { Icon(screen.icon, contentDescription = screen.title) },
                            label = { Text(screen.title) },
                            selected = currentScreen == screen,
                            onClick = { currentScreen = screen },
                            colors = NavigationBarItemDefaults.colors(
                                selectedIconColor = MaterialTheme.colorScheme.primary,
                                unselectedIconColor = MaterialTheme.colorScheme.outline
                            )
                        )
                    }
                }
            }
        ) { paddingValues ->
            val modifier = Modifier.padding(paddingValues)
            
            // Trigger synchronization feeds when active screen switches
            LaunchedEffect(currentScreen) {
                when (currentScreen) {
                    Screen.Dashboard -> dashboardViewModel.refresh()
                    Screen.Explorer -> fileExplorerViewModel.refresh()
                    Screen.Analytics -> analyticsViewModel.refresh()
                    Screen.Settings -> { /* No-op */ }
                }
            }

            when (currentScreen) {
                Screen.Dashboard -> DashboardScreen(
                    viewModel = dashboardViewModel,
                    onNavigateToExplorer = { currentScreen = Screen.Explorer },
                    modifier = modifier
                )
                Screen.Explorer -> FileExplorerScreen(
                    viewModel = fileExplorerViewModel,
                    modifier = modifier
                )
                Screen.Analytics -> AnalyticsScreen(
                    viewModel = analyticsViewModel,
                    modifier = modifier
                )
                Screen.Settings -> SettingsScreen(
                    viewModel = settingsViewModel,
                    modifier = modifier
                )
            }
        }
    }
}
