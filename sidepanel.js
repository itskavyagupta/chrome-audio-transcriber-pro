const transcriptDiv = document.getElementById("transcript");
const statusDiv = document.getElementById("status");
const stopBtn = document.getElementById("stopBtn");
const copyBtn = document.getElementById("copyBtn");
const downloadBtn = document.getElementById("downloadBtn");
const clearBtn = document.getElementById("clearBtn");
const currentTabInfo = document.getElementById("currentTabInfo");
const recordingTimer = document.getElementById("recordingTimer");
const chunkCounter = document.getElementById("chunkCounter");
const exportJsonBtn = document.getElementById("exportJsonBtn");

let transcriptData = [];
let isRecording = false;
let currentTab = null;
let recordingStartTime = null;
let timerInterval = null;
let totalChunks = 0;

// Initialize the sidepanel
document.addEventListener("DOMContentLoaded", () => {
    console.log("Enhanced sidepanel loaded");
    setupTabNavigation();
    updateUI();
    checkInitialStatus();
});

// Setup tab navigation
function setupTabNavigation() {
    const tabButtons = document.querySelectorAll('.tab-btn');
    const tabPanels = document.querySelectorAll('.tab-panel');

    tabButtons.forEach(button => {
        button.addEventListener('click', () => {
            const targetTab = button.dataset.tab;

            // Update button states
            tabButtons.forEach(btn => btn.classList.remove('active'));
            button.classList.add('active');

            // Update panel visibility
            tabPanels.forEach(panel => {
                panel.classList.remove('active');
                if (panel.id === targetTab + '-tab') {
                    panel.classList.add('active');
                }
            });
        });
    });
}

// Listen for messages from background script
chrome.runtime.onMessage.addListener((msg) => {
    console.log("Sidepanel received message:", msg);

    switch (msg.action) {
        case "updateTranscript":
            addTranscriptEntry(msg.text, msg.chunkInfo, msg.tabInfo);
            break;
        case "status":
            updateStatus(msg.text, msg.tabInfo);
            break;
        case "recordingStarted":
            handleRecordingStarted(msg.tabInfo);
            break;
        case "recordingStopped":
            handleRecordingStopped();
            break;
        case "tabSwitched":
            handleTabSwitched(msg.tabInfo);
            break;
        case "tabAudioChanged":
            handleTabAudioChanged(msg.tabId, msg.audible, msg.tabInfo);
            break;
        case "updateDuration":
            updateRecordingTimer(msg.duration);
            break;
        case "sidePanelOpened":
            showStatus("Side panel opened successfully!", false);
            break;
    }
});

function addTranscriptEntry(text, chunkInfo = {}, tabInfo = null) {
    if (!text || text.trim() === "" || text === "[No transcription available]" || text === "[No speech detected]") {
        // Still count the chunk but don't add empty entry
        if (chunkInfo.chunkNumber) {
            totalChunks = Math.max(totalChunks, chunkInfo.chunkNumber);
            updateChunkCounter();
        }
        return;
    }

    const timestamp = chunkInfo.timestamp || new Date().toLocaleTimeString();
    const entry = {
        id: Date.now() + Math.random(), // Unique ID
        timestamp: timestamp,
        text: text.trim(),
        chunkNumber: chunkInfo.chunkNumber || 0,
        tabTitle: chunkInfo.tabTitle || tabInfo?.title || currentTab?.title || "Unknown Tab",
        tabId: chunkInfo.tabId || tabInfo?.id || currentTab?.id || 0,
        hasOverlap: chunkInfo.hasOverlap || false
    };

    transcriptData.push(entry);
    totalChunks = Math.max(totalChunks, entry.chunkNumber);
    renderTranscript();
    updateChunkCounter();

    // Show notification for new transcript
    showTranscriptNotification(entry);

    // Auto-scroll to bottom
    setTimeout(() => {
        transcriptDiv.scrollTop = transcriptDiv.scrollHeight;
    }, 100);
}

function renderTranscript() {
    if (transcriptData.length === 0) {
        transcriptDiv.innerHTML = '';
        return;
    }

    const html = transcriptData.map(entry => {
        const overlapBadge = entry.hasOverlap ? '🔗' : '';
        const chunkBadge = entry.chunkNumber ? `#${entry.chunkNumber}` : '';

        return `
            <div class="transcript-entry" data-id="${entry.id}">
                <div class="transcript-meta">
                    <span class="transcript-badge">${entry.timestamp}</span>
                    ${chunkBadge ? `<span class="transcript-badge">${chunkBadge}</span>` : ''}
                    ${overlapBadge ? `<span class="transcript-badge">${overlapBadge}</span>` : ''}
                    <span class="transcript-badge">${entry.tabTitle}</span>
                </div>
                <div class="transcript-text">${entry.text}</div>
            </div>
        `;
    }).join('');

    transcriptDiv.innerHTML = html;
}

function updateStatus(text, tabInfo = null) {
    if (statusDiv) {
        statusDiv.textContent = text;
        statusDiv.style.display = 'block';

        // Auto-hide status after 3 seconds if not recording
        if (!isRecording) {
            setTimeout(() => {
                statusDiv.style.display = 'none';
            }, 3000);
        }
    }
}

function showStatus(message, isError = false) {
    if (statusDiv) {
        statusDiv.textContent = message;
        statusDiv.className = `status ${isError ? 'error' : 'info'}`;
        statusDiv.style.display = 'block';

        setTimeout(() => {
            if (!isRecording) {
                statusDiv.style.display = 'none';
            }
        }, isError ? 5000 : 3000);
    }
}

function handleRecordingStarted(tabInfo) {
    isRecording = true;
    currentTab = tabInfo;
    recordingStartTime = Date.now();

    updateCurrentTabInfo(tabInfo);
    startRecordingTimer();
    updateUI();

    showStatus(`Recording started from: ${tabInfo.title}`, false);
}

function handleRecordingStopped() {
    isRecording = false;
    currentTab = null;
    recordingStartTime = null;

    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }

    updateCurrentTabInfo(null);
    updateUI();

    showStatus("Recording stopped", false);
}

function handleTabSwitched(tabInfo) {
    currentTab = tabInfo;
    updateCurrentTabInfo(tabInfo);
    showStatus(`Switched to: ${tabInfo.title}`, false);
}

function handleTabAudioChanged(tabId, audible, tabInfo) {
    if (currentTab && currentTab.id === tabId) {
        const status = audible ? "🔊 Audio playing" : "🔇 No audio";
        showStatus(`${tabInfo.title} - ${status}`, !audible);
    }
}

function updateCurrentTabInfo(tabInfo) {
    if (currentTabInfo) {
        if (tabInfo) {
            currentTabInfo.textContent = `${tabInfo.title} (Tab ID: ${tabInfo.id})`;
        } else {
            currentTabInfo.textContent = "No active recording";
        }
    }
}

function startRecordingTimer() {
    if (timerInterval) {
        clearInterval(timerInterval);
    }

    timerInterval = setInterval(() => {
        if (recordingStartTime) {
            const duration = Date.now() - recordingStartTime;
            updateRecordingTimer(duration);
        }
    }, 1000);
}

function updateRecordingTimer(duration) {
    if (recordingTimer) {
        const minutes = Math.floor(duration / 60000);
        const seconds = Math.floor((duration % 60000) / 1000);
        recordingTimer.textContent = `${minutes}:${seconds.toString().padStart(2, '0')}`;
    }
}

function updateChunkCounter() {
    if (chunkCounter) {
        chunkCounter.textContent = totalChunks.toString();
    }
}

function updateUI() {
    // Update button states based on recording status
    if (stopBtn) {
        stopBtn.disabled = !isRecording;
    }

    // Update export buttons based on transcript data
    const hasData = transcriptData.length > 0;
    if (copyBtn) copyBtn.disabled = !hasData;
    if (downloadBtn) downloadBtn.disabled = !hasData;
    if (exportJsonBtn) exportJsonBtn.disabled = !hasData;
}

function showTranscriptNotification(entry) {
    const notification = document.createElement('div');
    notification.className = 'notification';
    notification.textContent = `New transcript: ${entry.text.substring(0, 50)}${entry.text.length > 50 ? '...' : ''}`;

    document.body.appendChild(notification);

    setTimeout(() => {
        if (notification.parentNode) {
            notification.parentNode.removeChild(notification);
        }
    }, 3000);
}

function checkInitialStatus() {
    // Check recording status on load
    chrome.runtime.sendMessage({ action: "getStatus" }, (response) => {
        if (response && response.isRecording) {
            handleRecordingStarted(response.currentTab);
            if (response.recordingDuration) {
                updateRecordingTimer(response.recordingDuration);
            }
        }
    });
}

// Button event handlers
if (stopBtn) {
    stopBtn.addEventListener('click', () => {
        chrome.runtime.sendMessage({ action: "stopCapture" });
    });
}

if (copyBtn) {
    copyBtn.addEventListener('click', () => {
        const text = transcriptData.map(entry => 
            `[${entry.timestamp}] ${entry.text}`
        ).join('\n\n');

        navigator.clipboard.writeText(text).then(() => {
            showStatus("Transcript copied to clipboard!", false);
        }).catch(err => {
            console.error('Failed to copy:', err);
            showStatus("Failed to copy transcript", true);
        });
    });
}

if (downloadBtn) {
    downloadBtn.addEventListener('click', () => {
        const text = transcriptData.map(entry => 
            `[${entry.timestamp}] ${entry.tabTitle}\n${entry.text}\n`
        ).join('\n');

        const blob = new Blob([text], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `transcript-${new Date().toISOString().split('T')[0]}.txt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        showStatus("Transcript downloaded!", false);
    });
}

if (exportJsonBtn) {
    exportJsonBtn.addEventListener('click', () => {
        const data = {
            exportDate: new Date().toISOString(),
            totalEntries: transcriptData.length,
            totalChunks: totalChunks,
            transcripts: transcriptData
        };

        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `transcript-data-${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        showStatus("JSON data exported!", false);
    });
}

if (clearBtn) {
    clearBtn.addEventListener('click', () => {
        if (confirm('Are you sure you want to clear all transcripts? This action cannot be undone.')) {
            transcriptData = [];
            totalChunks = 0;
            renderTranscript();
            updateChunkCounter();
            updateUI();
            showStatus("Transcripts cleared", false);
        }
    });
}

console.log("Sidepanel script loaded successfully");