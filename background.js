import { API_KEY } from './config.js';

let mediaStream;
let mediaRecorder;
let chunks = [];
let captureInterval;
let isRecording = false;
let currentTabInfo = null;
let recordingStartTime = null;
let lastChunkEndTime = 0;
let retryCount = 0;

const MAX_RETRY_ATTEMPTS = 3;
const CHUNK_DURATION = 30000; // 30 seconds
const OVERLAP_DURATION = 3000; // 3 seconds overlap

chrome.runtime.onMessage.addListener(async (msg, sender, sendResponse) => {
    try {
        if (msg.action === "startCapture") {
            await startCapture(msg.tabId);
            sendResponse({ success: true });
        } else if (msg.action === "stopCapture") {
            await stopCapture();
            sendResponse({ success: true });
        } else if (msg.action === "getStatus") {
            sendResponse({
                isRecording: isRecording,
                currentTab: currentTabInfo,
                recordingDuration: recordingStartTime ? Date.now() - recordingStartTime : 0
            });
        } else if (msg.action === "switchTab") {
            await switchToTab(msg.tabId);
            sendResponse({ success: true });
        } else if (msg.action === "openSidePanel") {
            await openSidePanel();
            sendResponse({ success: true });
        }
    } catch (error) {
        console.error("Error in message handler:", error);
        sendResponse({ success: false, error: error.message });
    }
    return true; // Keep message channel open for async response
});

async function openSidePanel() {
    try {
        // Get the current window
        const window = await chrome.windows.getCurrent();
        // Open the side panel
        await chrome.sidePanel.open({ windowId: window.id });
        // Send confirmation message
        chrome.runtime.sendMessage({ action: "sidePanelOpened" });
        console.log("Side panel opened successfully");
    } catch (error) {
        console.error("Error opening side panel:", error);
        throw new Error("Failed to open side panel: " + error.message);
    }
}

async function startCapture(tabId) {
    try {
        if (isRecording) {
            throw new Error("Already recording. Stop current recording first.");
        }

        // Check if API key is set
        if (!API_KEY || API_KEY === 'your-gemini-api-key-here') {
            throw new Error("Please set your Gemini API key in config.js");
        }

        // Get tab information
        currentTabInfo = await chrome.tabs.get(tabId);
        recordingStartTime = Date.now();
        lastChunkEndTime = 0;
        retryCount = 0;

        console.log("Starting capture for tab:", currentTabInfo.title);

        chrome.runtime.sendMessage({
            action: "status",
            text: `Starting capture from: ${currentTabInfo.title}`,
            tabInfo: currentTabInfo
        });

        // Create offscreen document if it doesn't exist
        const existingContexts = await chrome.runtime.getContexts({});
        const offscreenDocument = existingContexts.find(
            (c) => c.contextType === 'OFFSCREEN_DOCUMENT'
        );

        if (!offscreenDocument) {
            console.log("Creating offscreen document");
            await chrome.offscreen.createDocument({
                url: 'offscreen.html',
                reasons: ['USER_MEDIA'],
                justification: 'Recording audio from chrome.tabCapture API for transcription with multi-tab support'
            });
        }

        // Get stream ID for the specific tab
        console.log("Getting media stream ID for tab:", tabId);
        const streamId = await chrome.tabCapture.getMediaStreamId({
            targetTabId: tabId
        });

        if (!streamId) {
            throw new Error(`Failed to get media stream from tab: ${currentTabInfo.title}. Make sure the tab has audio playing.`);
        }

        console.log("Got stream ID:", streamId);

        // Send the stream ID to the offscreen document
        chrome.runtime.sendMessage({
            type: 'start-recording',
            target: 'offscreen',
            data: {
                streamId: streamId,
                tabId: tabId,
                tabInfo: currentTabInfo,
                chunkDuration: CHUNK_DURATION,
                overlapDuration: OVERLAP_DURATION
            }
        });

        isRecording = true;

        // Start the recording timer
        startRecordingTimer();

        chrome.runtime.sendMessage({
            action: "status",
            text: `Recording from: ${currentTabInfo.title}`,
            tabInfo: currentTabInfo
        });

        chrome.runtime.sendMessage({ action: "recordingStarted", tabInfo: currentTabInfo });

        // Auto-open side panel after successful start
        setTimeout(async () => {
            try {
                await openSidePanel();
            } catch (error) {
                console.log("Could not auto-open side panel:", error);
            }
        }, 500);

    } catch (err) {
        console.error("Capture error:", err);
        const errorMessage = getErrorMessage(err);
        chrome.runtime.sendMessage({ action: "status", text: errorMessage });
        throw err;
    }
}

async function switchToTab(newTabId) {
    try {
        if (!isRecording) {
            throw new Error("No active recording to switch. Start recording first.");
        }

        // Get new tab information
        const newTabInfo = await chrome.tabs.get(newTabId);

        chrome.runtime.sendMessage({
            action: "status",
            text: `Switching to: ${newTabInfo.title}...`
        });

        // Stop current recording
        chrome.runtime.sendMessage({
            type: 'stop-recording',
            target: 'offscreen'
        });

        // Wait a moment for cleanup
        await new Promise(resolve => setTimeout(resolve, 1000));

        // Get new stream ID
        const streamId = await chrome.tabCapture.getMediaStreamId({
            targetTabId: newTabId
        });

        if (!streamId) {
            throw new Error(`Failed to capture audio from: ${newTabInfo.title}`);
        }

        // Update current tab info
        currentTabInfo = newTabInfo;

        // Start recording from new tab
        chrome.runtime.sendMessage({
            type: 'start-recording',
            target: 'offscreen',
            data: {
                streamId: streamId,
                tabId: newTabId,
                tabInfo: newTabInfo,
                chunkDuration: CHUNK_DURATION,
                overlapDuration: OVERLAP_DURATION
            }
        });

        chrome.runtime.sendMessage({
            action: "status",
            text: `Now recording from: ${newTabInfo.title}`,
            tabInfo: newTabInfo
        });

        chrome.runtime.sendMessage({ action: "tabSwitched", tabInfo: newTabInfo });

    } catch (error) {
        console.error("Error switching tab:", error);
        chrome.runtime.sendMessage({
            action: "status",
            text: "Error switching tab: " + error.message
        });
        throw error;
    }
}

function startRecordingTimer() {
    // Update recording duration every second
    const timer = setInterval(() => {
        if (!isRecording) {
            clearInterval(timer);
            return;
        }

        const duration = Date.now() - recordingStartTime;
        chrome.runtime.sendMessage({
            action: "updateDuration",
            duration: duration
        });
    }, 1000);
}

async function stopCapture() {
    try {
        isRecording = false;
        currentTabInfo = null;
        recordingStartTime = null;

        // Stop recording in offscreen document
        chrome.runtime.sendMessage({
            type: 'stop-recording',
            target: 'offscreen'
        });

        chrome.runtime.sendMessage({ action: "status", text: "Recording stopped" });
        chrome.runtime.sendMessage({ action: "recordingStopped" });

    } catch (err) {
        console.error("Stop capture error:", err);
        chrome.runtime.sendMessage({ action: "status", text: "Error stopping: " + err.message });
    }
}

async function transcribeBlob(base64Audio, chunkInfo = {}) {
    try {
        console.log("Starting transcription for chunk:", chunkInfo.chunkNumber);

        chrome.runtime.sendMessage({
            action: "status",
            text: `Transcribing chunk ${chunkInfo.chunkNumber || ''}...`
        });

        // Fixed API request format for Gemini
        const requestBody = {
            contents: [{
                role: "user",
                parts: [
                    { text: "Please transcribe this audio to text. Provide only the transcription without any additional commentary. If there's no speech, respond with '[No speech detected]'." },
                    {
                        inline_data: {
                            mime_type: "audio/webm",
                            data: base64Audio
                        }
                    }
                ]
            }],
            generationConfig: {
                temperature: 0.1,
                maxOutputTokens: 1024
            }
        };

        console.log("Making API request to Gemini...");

        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${API_KEY}`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(requestBody)
            }
        );

        if (!response.ok) {
            const errorText = await response.text();
            console.error("API response error:", response.status, errorText);
            throw new Error(`API request failed: ${response.status} - ${errorText}`);
        }

        const data = await response.json();
        console.log("API response:", data);

        if (data.error) {
            throw new Error(`API Error: ${data.error.message}`);
        }

        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "[No transcription available]";
        console.log("Transcription result:", text);

        // Reset retry count on success
        retryCount = 0;

        chrome.runtime.sendMessage({
            action: "updateTranscript",
            text: text.trim(),
            chunkInfo: chunkInfo,
            tabInfo: currentTabInfo
        });

        chrome.runtime.sendMessage({
            action: "status",
            text: isRecording ? `Recording from: ${currentTabInfo?.title || 'Unknown tab'}` : "Stopped"
        });

    } catch (err) {
        console.error("Transcription error:", err);

        // Implement retry logic with exponential backoff
        if (retryCount < MAX_RETRY_ATTEMPTS) {
            retryCount++;
            const delay = Math.pow(2, retryCount) * 1000; // Exponential backoff

            chrome.runtime.sendMessage({
                action: "status",
                text: `Transcription failed. Retrying in ${delay / 1000}s... (Attempt ${retryCount}/${MAX_RETRY_ATTEMPTS})`
            });

            setTimeout(() => {
                transcribeBlob(base64Audio, chunkInfo);
            }, delay);
        } else {
            // Max retries reached
            retryCount = 0;
            const errorMessage = getErrorMessage(err);
            chrome.runtime.sendMessage({
                action: "status",
                text: `Transcription failed after ${MAX_RETRY_ATTEMPTS} attempts: ${errorMessage}`
            });
        }
    }
}

function getErrorMessage(error) {
    const message = error.message.toLowerCase();
    if (message.includes('api key')) {
        return "Invalid API key. Please check your Gemini API key in config.js";
    } else if (message.includes('quota') || message.includes('rate limit')) {
        return "API quota exceeded. Please try again later or check your API limits";
    } else if (message.includes('network') || message.includes('fetch')) {
        return "Network error. Please check your internet connection";
    } else if (message.includes('stream')) {
        return "Audio capture failed. Make sure the tab has audio playing";
    } else if (message.includes('permission')) {
        return "Permission denied. Please grant necessary permissions and try again";
    } else {
        return `Error: ${error.message}`;
    }
}

// Handle messages from offscreen document
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === "transcribeAudio") {
        console.log("Received transcription request from offscreen document");
        transcribeBlob(message.audioData, message.chunkInfo);
    }
});

// Handle extension startup
chrome.runtime.onStartup.addListener(() => {
    console.log("Audio Transcriber Extension started");
});

chrome.runtime.onInstalled.addListener(() => {
    console.log("Audio Transcriber Extension installed");
});

// Handle tab updates to track audio status
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (isRecording && currentTabInfo && tabId === currentTabInfo.id) {
        if (changeInfo.audible !== undefined) {
            chrome.runtime.sendMessage({
                action: "tabAudioChanged",
                tabId: tabId,
                audible: changeInfo.audible,
                tabInfo: tab
            });
        }
    }
});