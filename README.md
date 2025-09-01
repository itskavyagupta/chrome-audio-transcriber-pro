# Audio Transcriber Pro - Chrome Extension

A sophisticated Chrome extension for real-time audio transcription with advanced features including multi-tab support, intelligent audio overlap processing, and comprehensive export capabilities. Uses Google Gemini AI for accurate speech-to-text conversion.

## 🚀 Features

### Core Functionality
- **Real-time Audio Transcription**: Captures and transcribes audio from any Chrome tab in real-time using Google Gemini AI
- **Multi-tab Support**: Switch between tabs during recording without losing transcription continuity
- **Advanced Audio Processing**: 30-second chunks with 3-second overlap for seamless, gap-free transcription
- **Intelligent Error Handling**: Retry logic with exponential backoff for API failures

### Advanced Features
- **Overlap Technology**: Prevents transcription gaps when processing audio chunks
- **Tab Audio Detection**: Monitors and displays audio status of tabs
- **Recording Timer**: Real-time duration tracking with chunk counting
- **Multiple Export Options**: Copy to clipboard, download as TXT, export as JSON with metadata
- **Status Monitoring**: Comprehensive status updates and error reporting
- **Tab Switching**: Seamlessly switch recording source between tabs mid-session

## 📋 Requirements

- **Chrome Browser**: Manifest V3 compatible (Chrome 88+)
- **Google Gemini API Key**: Free from Google AI Studio
- **Active Audio**: Tabs must have audio content playing for transcription

## 🛠️ Installation

### Step 1: Get Your API Key
1. Visit [Google AI Studio](https://makersuite.google.com/app/apikey)
2. Sign in with your Google account
3. Click "Create API Key"
4. Copy the generated API key

### Step 2: Configure the Extension
1. Download and extract the extension files
2. Open `config.js` in a text editor
3. Replace `'your-gemini-api-key-here'` with your actual API key:
```javascript
export const API_KEY = 'your-actual-api-key-here';
```
4. Save the file

### Step 3: Load the Extension
1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode" (toggle in top right corner)
3. Click "Load unpacked"
4. Select the folder containing the extension files
5. The extension icon will appear in your browser toolbar

## 🎯 How to Use

### ⚠️ Important: Opening the Side Panel
**To view transcriptions, you MUST open the side panel manually, and do it BEFORE oepning the pop up:**
- Right-click the extension icon in your toolbar
- Select "Open side panel" from the context menu
- The side panel will open on the right side of your browser
- Switch to the "Transcription" tab to see real-time transcription results

### Getting Started
1. **Navigate to a tab with audio** (YouTube, podcast, video call, etc.)
2. **Click the extension icon** in your browser toolbar
3. **Select the tab** you want to record from the dropdown menu
4. **Click "Start Recording"** - recording will begin immediately
5. **Open the side panel** by right-clicking the extension icon and selecting "Open side panel"



### Interface Overview

#### Extension Popup
- **Tab Selection**: Dropdown showing all available tabs (🔊 indicates audio)
- **Start/Stop Recording**: Primary control buttons
- **Switch Tab**: Change recording source without stopping (appears during recording)
- **Status Display**: Shows current recording status and any errors

#### Side Panel - Controls Tab
- **Current Tab Info**: Shows which tab is being recorded
- **Recording Timer**: Live elapsed time counter
- **Chunk Counter**: Number of audio segments processed
- **Control Buttons**: 
  - **Stop**: End the recording session
  - **Clear**: Remove all transcribed text
  - **Copy**: Copy all transcriptions to clipboard
  - **Save TXT**: Download as plain text file
  - **Save JSON**: Export structured data with metadata

#### Side Panel - Transcription Tab
- **Real-time Transcript**: Live transcription results as they arrive
- **Timestamp Badges**: When each segment was recorded
- **Chunk Indicators**: Shows segment numbers and overlap status (🔗)
- **Tab Source**: Which tab each transcription came from

### Advanced Usage

#### Switching Between Tabs
1. During recording, stop it.
2. Select a different tab from the dropdown in the popup
3. Recording continues seamlessly from the new tab
4. Transcription history is preserved

#### Export Options
Stop the recording before exproting.
- **Copy**: Quick clipboard copy for pasting elsewhere
- **Save TXT**: Human-readable text file with timestamps
- **Save JSON**: Structured data including metadata, timestamps, and tab information

## 🔧 Troubleshooting

### Common Issues

**❌ "Please set your Gemini API key"**
- Ensure you've edited `config.js` with your actual API key
- The key should not contain quotes or extra characters
- Reload the extension after making changes

**❌ "Failed to get media stream"**
- Ensure the selected tab has audio actively playing
- Check that the tab isn't muted
- Try refreshing the tab and restarting recording
- Some sites may block audio capture

**❌ "No transcription available"**
- Audio may be too quiet or unclear
- Background noise can interfere with transcription
- Check your internet connection for API access
- Try recording a different audio source

**❌ Side panel not showing transcriptions**
- Make sure you right-clicked the extension icon and selected "Open side panel"
- Switch to the "Transcription" tab in the side panel
- Check that recording is actually active (red recording indicator)

**❌ "API quota exceeded"**
- You've reached your free tier limit on Google Gemini
- Check your usage at Google AI Studio
- Wait for quota reset or upgrade your account

### Performance Tips
- **Close unused tabs** to improve performance
- **Use headphones** to prevent audio feedback
- **Ensure stable internet** for consistent API access
- **Choose high-quality audio sources** for better transcription accuracy

## 🔒 Privacy & Security

### Data Handling
- **Audio Processing**: Audio is processed in real-time and not stored permanently
- **Transcriptions**: Kept locally in browser storage only
- **API Communication**: Direct connection to Google Gemini (no intermediary servers)
- **No Data Collection**: Extension doesn't collect or transmit personal information

### Required Permissions
- **tabCapture**: Record audio from browser tabs
- **storage**: Save transcription data locally
- **tabs**: Access tab information and status
- **sidePanel**: Display transcription interface
- **offscreen**: Handle audio recording in background

## 🆕 Version Notes

This extension uses advanced audio processing techniques including:
- Intelligent audio overlap to prevent transcription gaps
- Multi-tab recording with seamless switching
- Comprehensive error handling and retry mechanisms
- Professional-grade UI with export capabilities

---

**Note**: This extension provides real-time transcription for accessibility, note-taking, and content creation purposes. Always respect copyright and privacy when recording audio content.