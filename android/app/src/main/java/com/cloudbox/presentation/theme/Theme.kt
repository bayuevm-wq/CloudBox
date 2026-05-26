package com.cloudbox.presentation.theme

import android.app.Activity
import android.os.Build
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat

// Colors matching our Web Dashboard
val BrandBlue = Color(0xFF3B82F6)
val BrandDarkBlue = Color(0xFF1E40AF)
val BrandLightBlue = Color(0xFFEFF6FF)

val SlateDarkBackground = Color(0xFF0B0F19)
val SlateDarkCard = Color(0xFF111827)
val SlateDarkOutline = Color(0xFF1F2937)

private val DarkColorScheme = darkColorScheme(
    primary = BrandBlue,
    secondary = BrandDarkBlue,
    background = SlateDarkBackground,
    surface = SlateDarkCard,
    onPrimary = Color.White,
    onBackground = Color(0xFFF3F4F6),
    onSurface = Color(0xFFE5E7EB),
    outline = SlateDarkOutline
)

private val LightColorScheme = lightColorScheme(
    primary = BrandBlue,
    secondary = BrandDarkBlue,
    background = Color(0xFFF9FAFB),
    surface = Color.White,
    onPrimary = Color.White,
    onBackground = Color(0xFF111827),
    onSurface = Color(0xFF374151),
    outline = Color(0xFFE5E7EB)
)

@Composable
fun CloudBoxTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    dynamicColor: Boolean = false, // Disable to force our custom brand colors
    content: @Composable () -> Unit
) {
    val colorScheme = when {
        dynamicColor && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> {
            val context = LocalContext.current
            if (darkTheme) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
        }
        darkTheme -> DarkColorScheme
        else -> LightColorScheme
    }
    
    val view = LocalView.current
    if (!view.isInEditMode) {
        SideEffect {
            val window = (view.context as Activity).window
            window.statusBarColor = colorScheme.background.toArgb()
            WindowCompat.getInsetsController(window, view).isAppearanceLightStatusBars = !darkTheme
        }
    }

    MaterialTheme(
        colorScheme = colorScheme,
        typography = Typography(),
        content = content
    )
}
