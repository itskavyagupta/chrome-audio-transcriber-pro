document.addEventListener("DOMContentLoaded", async () => {
    const tabSelect = document.getElementById("tabSelect");
    const startBtn = document.getElementById("startBtn");
    const stopBtn = document.getElementById("stopBtn");
    const switchTabBtn = document.getElementById("switchTabBtn");
    const openSidepanelBtn = document.getElementById("openSidepanelBtn");
    const status = document.getElementById("status");
    const recordingInfo = document.getElementById("recordingInfo");

    let isRecording = false;
    let currentTabInfo = null;

    function showStatus(message, isError = false) {
        status.textContent = message;
        status.className = `status ${isError ? 'error' : 'info'}`;
        status.style.display = 'block';
        setTimeout(() => {
            if (!isRecording) {
                status.style.display = 'none';
            }
        }, isError ? 5000 : 3000);
    }

    function updateRecordingInfo(tabInfo, duration = 0) {
        if (tabInfo && isRecording) {
            const minutes = Math.floor(duration / 60000);
            const seconds = Math.floor((duration % 60000) / 1000);
            const timeStr = `${minutes}:${seconds.toString().padStart(2, '0')}`;
            recordingInfo.innerHTML = `
                <div class="tab-name">🔴 Recording: ${tabInfo.title}</div>
                <div class="duration">Duration: ${timeStr}</div>
            `;
            recordingInfo.style.display = 'block';
        } else {
            recordingInfo.style.display = 'none';
        }
    }

    function updateUI() {
        startBtn.style.display = isRecording ? 'none' : 'block';
        stopBtn.style.display = isRecording ? 'block' : 'none';
        switchTabBtn.style.display = isRecording ? 'inline-block' : 'none';
        tabSelect.disabled = isRecording;

        updateRecordingInfo(currentTabInfo);
    }

    async function loadTabs() {
        try {
            showStatus("Loading tabs...");

            const tabs = await chrome.tabs.query({});
            const audioTabs = tabs.filter(tab => 
                !tab.url.startsWith('chrome://') && 
                !tab.url.startsWith('chrome-extension://') &&
                !tab.url.startsWith('about:')
            );

            tabSelect.innerHTML = '';

            if (audioTabs.length === 0) {
                tabSelect.innerHTML = '<option value="">No suitable tabs found</option>';
                showStatus("No tabs available for recording", true);
                return;
            }

            const defaultOption = document.createElement('option');
            defaultOption.value = '';
            defaultOption.textContent = 'Select a tab to record';
            tabSelect.appendChild(defaultOption);

            audioTabs.forEach(tab => {
                const option = document.createElement('option');
                option.value = tab.id;
                const title = tab.title?.length > 50 ? tab.title.substring(0, 50) + '...' : tab.title;
                const audioIndicator = tab.audible ? '🔊 ' : '';
                option.textContent = `${audioIndicator}${title}`;
                tabSelect.appendChild(option);
            });

            status.style.display = 'none';

        } catch (error) {
            console.error('Error loading tabs:', error);
            showStatus("Error loading tabs: " + error.message, true);
        }
    }

    async function checkRecordingStatus() {
        try {
            const response = await chrome.runtime.sendMessage({ action: "getStatus" });
            if (response && response.isRecording) {
                isRecording = true;
                currentTabInfo = response.currentTab;
                if (response.recordingDuration) {
                    updateRecordingInfo(currentTabInfo, response.recordingDuration);
                }
                updateUI();
            }
        } catch (error) {
            console.error('Error checking status:', error);
        }
    }

    // Event listeners
    startBtn.addEventListener('click', async () => {
        const selectedTabId = parseInt(tabSelect.value);

        if (!selectedTabId) {
            showStatus("Please select a tab to record", true);
            return;
        }

        try {
            showStatus("Starting recording...");
            const response = await chrome.runtime.sendMessage({ 
                action: "startCapture", 
                tabId: selectedTabId 
            });

            if (response.success) {
                isRecording = true;
                currentTabInfo = await chrome.tabs.get(selectedTabId);
                updateUI();
                showStatus(`Recording started from: ${currentTabInfo.title}`);
            } else {
                throw new Error(response.error || "Failed to start recording");
            }
        } catch (error) {
            console.error('Start recording error:', error);
            showStatus("Error: " + error.message, true);
        }
    });

    stopBtn.addEventListener('click', async () => {
        try {
            showStatus("Stopping recording...");
            await chrome.runtime.sendMessage({ action: "stopCapture" });

            isRecording = false;
            currentTabInfo = null;
            updateUI();
            showStatus("Recording stopped");
        } catch (error) {
            console.error('Stop recording error:', error);
            showStatus("Error stopping recording: " + error.message, true);
        }
    });

    switchTabBtn.addEventListener('click', async () => {
        const selectedTabId = parseInt(tabSelect.value);

        if (!selectedTabId) {
            showStatus("Please select a tab to switch to", true);
            return;
        }

        if (selectedTabId === currentTabInfo?.id) {
            showStatus("Already recording from this tab", true);
            return;
        }

        try {
            showStatus("Switching tabs...");
            const response = await chrome.runtime.sendMessage({ 
                action: "switchTab", 
                tabId: selectedTabId 
            });

            if (response.success) {
                currentTabInfo = await chrome.tabs.get(selectedTabId);
                updateUI();
                showStatus(`Switched to: ${currentTabInfo.title}`);
            } else {
                throw new Error(response.error || "Failed to switch tab");
            }
        } catch (error) {
            console.error('Switch tab error:', error);
            showStatus("Error switching tab: " + error.message, true);
        }
    });

    openSidepanelBtn.addEventListener('click', async () => {
        try {
            await chrome.runtime.sendMessage({ action: "openSidePanel" });
        } catch (error) {
            console.error('Error opening side panel:', error);
            showStatus("Error opening side panel: " + error.message, true);
        }
    });

    // Listen for messages from background
    chrome.runtime.onMessage.addListener((msg) => {
        switch (msg.action) {
            case "recordingStarted":
                isRecording = true;
                currentTabInfo = msg.tabInfo;
                updateUI();
                break;

            case "recordingStopped":
                isRecording = false;
                currentTabInfo = null;
                updateUI();
                break;

            case "tabSwitched":
                currentTabInfo = msg.tabInfo;
                updateUI();
                break;

            case "updateDuration":
                if (isRecording && currentTabInfo) {
                    updateRecordingInfo(currentTabInfo, msg.duration);
                }
                break;

            case "status":
                if (msg.text) {
                    showStatus(msg.text, msg.text.toLowerCase().includes('error'));
                }
                break;
        }
    });

    // Initialize
    await loadTabs();
    await checkRecordingStatus();
    updateUI();

    // Refresh tabs when popup is opened
    chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
        if (changeInfo.status === 'complete') {
            setTimeout(loadTabs, 500);
        }
    });

    chrome.tabs.onRemoved.addListener(() => {
        setTimeout(loadTabs, 500);
    });
});