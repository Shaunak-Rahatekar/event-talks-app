// --- Application State ---
const state = {
    entries: [],       // Raw entries from API
    notes: [],         // Parsed individual update items
    filteredNotes: [], // Notes after applying active filters
    dates: [],         // List of unique dates
    activeFilters: {
        category: 'all',
        search: '',
        date: 'all'     // 'all' or specific date string (e.g., 'June 15, 2026')
    },
    theme: 'dark'
};

// --- DOM Elements ---
const DOM = {
    refreshBtn: document.getElementById('refreshBtn'),
    refreshIcon: document.getElementById('refreshIcon'),
    searchInput: document.getElementById('searchInput'),
    clearSearch: document.getElementById('clearSearch'),
    tagFilters: document.querySelectorAll('.tag-filter'),
    dateList: document.getElementById('dateList'),
    feedSection: document.getElementById('feedSection'),
    currentFeedTitle: document.getElementById('currentFeedTitle'),
    updateCountBadge: document.getElementById('updateCountBadge'),
    alertContainer: document.getElementById('alertContainer'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    exportCsvBtn: document.getElementById('exportCsvBtn'),
    mobileMenuToggle: document.getElementById('mobileMenuToggle'),
    exportFilteredBtn: document.getElementById('exportFilteredBtn'),
    exportAllBtn: document.getElementById('exportAllBtn'),
    clearAllFiltersBtn: document.getElementById('clearAllFiltersBtn'),
    
    // Modal Elements
    tweetModal: document.getElementById('tweetModal'),
    closeModalBtn: document.getElementById('closeModalBtn'),
    tweetTextarea: document.getElementById('tweetTextarea'),
    tweetPreview: document.getElementById('tweetPreview'),
    sourceNoteTitle: document.getElementById('sourceNoteTitle'),
    copyTweetBtn: document.getElementById('copyTweetBtn'),
    postTweetBtn: document.getElementById('postTweetBtn'),
    charCount: document.getElementById('charCount'),
    progressRingCircle: document.getElementById('progressRingCircle'),
    
    // Toast
    toast: document.getElementById('toastNotification'),
    toastMessage: document.getElementById('toastMessage')
};

// --- Helper: Parse XML Content to structured release items ---
function parseReleaseContent(htmlContent, dateText, entryLink) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlContent, 'text/html');
    const items = [];
    
    let currentType = 'Other';
    let currentContentNodes = [];
    
    const children = Array.from(doc.body.childNodes);
    
    children.forEach((node, index) => {
        // If it's a heading, it signals the start of a new release item type
        if (node.nodeType === Node.ELEMENT_NODE && /^H[1-6]$/i.test(node.tagName)) {
            // Save the previous item if it exists
            if (currentContentNodes.length > 0) {
                items.push(createReleaseItemObj(currentType, currentContentNodes, dateText, entryLink));
                currentContentNodes = [];
            }
            currentType = node.textContent.trim();
        } else {
            // Otherwise, it belongs to the current item's description
            currentContentNodes.push(node);
        }
        
        // Handle the last element
        if (index === children.length - 1 && (currentContentNodes.length > 0 || currentType)) {
            items.push(createReleaseItemObj(currentType, currentContentNodes, dateText, entryLink));
        }
    });
    
    // Fallback if the parsing yielded nothing (e.g. malformed or empty H3s)
    if (items.length === 0 && htmlContent.trim() !== '') {
        items.push({
            id: `item-${Math.random().toString(36).substr(2, 9)}`,
            type: 'Other',
            date: dateText,
            link: entryLink,
            contentHtml: htmlContent,
            textContent: doc.body.textContent.trim()
        });
    }
    
    return items;
}

function createReleaseItemObj(type, nodes, dateText, entryLink) {
    const tempDiv = document.createElement('div');
    nodes.forEach(n => tempDiv.appendChild(n.cloneNode(true)));
    
    // Check if the type matches known release note categories
    let normalizedType = 'Other';
    const lowerType = type.toLowerCase();
    if (lowerType.includes('feature')) normalizedType = 'Feature';
    else if (lowerType.includes('issue') || lowerType.includes('bug')) normalizedType = 'Issue';
    else if (lowerType.includes('deprecation') || lowerType.includes('deprecated')) normalizedType = 'Deprecation';
    else if (lowerType.includes('change') || lowerType.includes('update')) normalizedType = 'Change';
    
    return {
        id: `item-${Math.random().toString(36).substr(2, 9)}`,
        type: normalizedType,
        originalType: type,
        date: dateText,
        link: entryLink,
        contentHtml: tempDiv.innerHTML,
        textContent: tempDiv.textContent.trim()
    };
}

// --- API Calls ---
async function fetchReleaseNotes() {
    setLoadingState(true);
    showAlert(null); // Clear alerts
    
    try {
        const response = await fetch('/api/release-notes');
        const json = await response.json();
        
        if (!json.success) {
            throw new Error(json.error || "Failed to fetch feed data.");
        }
        
        // Handle offline cache warning banner visibility
        const offlineBanner = document.getElementById('offlineBanner');
        if (offlineBanner) {
            offlineBanner.style.display = json.is_cached ? 'flex' : 'none';
        }
        
        state.entries = json.data;
        
        // Process and parse all entries
        state.notes = [];
        state.entries.forEach(entry => {
            const parsedItems = parseReleaseContent(entry.content, entry.title, entry.link);
            state.notes.push(...parsedItems);
        });
        
        // Get unique dates
        state.dates = [...new Set(state.entries.map(e => e.title))];
        
        applyFilters();
        renderSidebar();
        
    } catch (error) {
        console.error("Fetch Error:", error);
        showAlert(`Error: Unable to retrieve release notes. (${error.message})`, 'danger');
        clearFeed();
    } finally {
        setLoadingState(false);
    }
}

// --- Actions & Filtering ---
function applyFilters() {
    state.filteredNotes = state.notes.filter(note => {
        // 1. Category filter
        const matchCategory = state.activeFilters.category === 'all' || 
                              note.type.toLowerCase() === state.activeFilters.category;
                              
        // 2. Search query filter
        const query = state.activeFilters.search.toLowerCase().trim();
        const matchSearch = query === '' || 
                            note.textContent.toLowerCase().includes(query) || 
                            note.type.toLowerCase().includes(query) ||
                            note.date.toLowerCase().includes(query);
                            
        // 3. Date sidebar filter
        const matchDate = state.activeFilters.date === 'all' || 
                          note.date === state.activeFilters.date;
                          
        return matchCategory && matchSearch && matchDate;
    });
    
    renderFeed();
    updateActiveFiltersBar();
}

function selectDateFilter(dateVal) {
    state.activeFilters.date = dateVal;
    
    // Update Sidebar Active Class
    const dateItems = DOM.dateList.querySelectorAll('.date-item');
    dateItems.forEach(item => {
        if (item.getAttribute('data-date') === dateVal) {
            item.classList.add('active');
        } else {
            item.classList.remove('active');
        }
    });
    
    // Update Title
    if (dateVal === 'all') {
        DOM.currentFeedTitle.textContent = "All Updates";
    } else {
        DOM.currentFeedTitle.textContent = `Updates for ${dateVal}`;
    }
    
    applyFilters();
}

// --- Render UI Components ---
function renderSidebar() {
    if (state.dates.length === 0) {
        DOM.dateList.innerHTML = '<div class="text-muted" style="font-size:13px; text-align:center;">No dates available</div>';
        return;
    }
    
    let html = `
        <div class="date-item ${state.activeFilters.date === 'all' ? 'active' : ''}" data-date="all">
            <span>Show All Dates</span>
            <span class="date-item-badge">${state.notes.length}</span>
        </div>
    `;
    
    state.dates.forEach(date => {
        // Count items for this date
        const count = state.notes.filter(n => n.date === date).length;
        html += `
            <div class="date-item ${state.activeFilters.date === date ? 'active' : ''}" data-date="${date}">
                <span>${date}</span>
                <span class="date-item-badge">${count}</span>
            </div>
        `;
    });
    
    DOM.dateList.innerHTML = html;
    
    // Attach event listeners to date items
    DOM.dateList.querySelectorAll('.date-item').forEach(item => {
        item.addEventListener('click', () => {
            selectDateFilter(item.getAttribute('data-date'));
        });
    });
}

function renderFeed() {
    DOM.updateCountBadge.textContent = `${state.filteredNotes.length} update${state.filteredNotes.length !== 1 ? 's' : ''}`;
    
    if (state.filteredNotes.length === 0) {
        DOM.feedSection.innerHTML = `
            <div class="empty-state" style="text-align: center; padding: 60px 20px; color: var(--text-secondary);">
                <i class="fa-regular fa-folder-open" style="font-size: 48px; color: var(--text-muted); margin-bottom: 16px; display: block;"></i>
                <h3>No updates found</h3>
                <p style="font-size: 14px; margin-top: 6px;">Try adjusting your filters or search keywords.</p>
            </div>
        `;
        return;
    }
    
    // Group notes by date for cleaner feed timeline structure
    const notesByDate = {};
    state.filteredNotes.forEach(note => {
        if (!notesByDate[note.date]) {
            notesByDate[note.date] = [];
        }
        notesByDate[note.date].push(note);
    });
    
    let html = '';
    // Sort dates descending in the view
    const sortedDates = Object.keys(notesByDate).sort((a, b) => new Date(b) - new Date(a));
    
    sortedDates.forEach(date => {
        html += `
            <div class="release-card-group">
                <div class="release-date-header">
                    <h3>${date}</h3>
                    <div class="release-date-line"></div>
                </div>
        `;
        
        notesByDate[date].forEach(note => {
            const badgeClass = note.type.toLowerCase();
            html += `
                <div class="release-item-card" id="${note.id}">
                    <div class="card-top">
                        <span class="badge ${badgeClass}" onclick="selectBadgeCategory(event, '${note.type.toLowerCase()}')" style="cursor: pointer;" title="Filter by ${note.type}">
                            <span class="dot ${badgeClass}"></span>
                            ${note.originalType}
                        </span>
                    </div>
                    <div class="card-content">
                        ${note.contentHtml}
                    </div>
                    <div class="card-actions">
                        <button class="btn-copy-action" onclick="copyNoteToClipboard('${note.id}')">
                            <i class="fa-regular fa-copy"></i>
                            Copy Text
                        </button>
                        <button class="btn-tweet-action" onclick="openTweetComposer('${note.id}')">
                            <i class="fa-brands fa-x-twitter"></i>
                            Tweet Update
                        </button>
                    </div>
                </div>
            `;
        });
        
        html += `</div>`; // Close group
    });
    
    DOM.feedSection.innerHTML = html;
}

// --- Loading & Notification States ---
function setLoadingState(isLoading) {
    if (isLoading) {
        DOM.refreshIcon.classList.add('spin-animation');
        DOM.refreshBtn.disabled = true;
        DOM.feedSection.innerHTML = `
            <div class="skeleton-card">
                <div class="skeleton-header"></div>
                <div class="skeleton-body"></div>
                <div class="skeleton-body" style="width: 80%;"></div>
            </div>
            <div class="skeleton-card">
                <div class="skeleton-header"></div>
                <div class="skeleton-body"></div>
                <div class="skeleton-body" style="width: 60%;"></div>
            </div>
        `;
        DOM.dateList.innerHTML = `
            <div class="skeleton-date-item"></div>
            <div class="skeleton-date-item"></div>
            <div class="skeleton-date-item"></div>
        `;
    } else {
        DOM.refreshIcon.classList.remove('spin-animation');
        DOM.refreshBtn.disabled = false;
    }
}

function clearFeed() {
    DOM.feedSection.innerHTML = '';
    DOM.dateList.innerHTML = '';
    DOM.updateCountBadge.textContent = '0 items';
}

function showAlert(message, type = 'danger') {
    if (!message) {
        DOM.alertContainer.innerHTML = '';
        return;
    }
    DOM.alertContainer.innerHTML = `
        <div class="alert alert-${type}">
            <i class="fa-solid fa-triangle-exclamation"></i>
            <span>${message}</span>
        </div>
    `;
}

function showToast(message, isSuccess = true) {
    DOM.toastMessage.textContent = message;
    const iconEl = DOM.toast.querySelector('.toast-icon');
    
    if (isSuccess) {
        iconEl.className = 'toast-icon success';
        iconEl.innerHTML = '<i class="fa-solid fa-circle-check animate-bounce"></i>';
    } else {
        iconEl.className = 'toast-icon danger';
        iconEl.innerHTML = '<i class="fa-solid fa-circle-xmark"></i>';
    }
    
    DOM.toast.classList.add('active');
    setTimeout(() => {
        DOM.toast.classList.remove('active');
    }, 3000);
}

// --- Twitter Intent & Composer Logic ---
window.openTweetComposer = function(noteId) {
    const note = state.notes.find(n => n.id === noteId);
    if (!note) return;
    
    state.activeTweetNote = note; // Track selected note for presets
    
    // Set default preset active
    document.querySelectorAll('.preset-btn').forEach(btn => {
        if (btn.getAttribute('data-preset') === 'standard') {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
    
    applyTweetFormat('standard');
    
    DOM.sourceNoteTitle.textContent = `${note.date} - ${note.originalType}`;
    
    // Open Modal
    DOM.tweetModal.classList.add('active');
    DOM.tweetTextarea.focus();
};

function updateCharCounter() {
    const text = DOM.tweetTextarea.value;
    const len = text.length;
    const remaining = 280 - len;
    
    DOM.charCount.textContent = remaining;
    
    // Update circle loader
    const dashArray = 62.83; // 2 * pi * r (r=10)
    const percentage = Math.min(len / 280, 1);
    const offset = dashArray - (percentage * dashArray);
    
    DOM.progressRingCircle.style.strokeDashoffset = offset;
    
    // Color stages
    if (remaining < 0) {
        DOM.progressRingCircle.style.stroke = '#ef4444'; // Red
        DOM.charCount.style.color = '#ef4444';
        DOM.postTweetBtn.disabled = true;
    } else if (remaining <= 20) {
        DOM.progressRingCircle.style.stroke = '#f59e0b'; // Amber
        DOM.charCount.style.color = '#f59e0b';
        DOM.postTweetBtn.disabled = false;
    } else {
        DOM.progressRingCircle.style.stroke = '#1d9bf0'; // Twitter Blue
        DOM.charCount.style.color = 'var(--text-muted)';
        DOM.postTweetBtn.disabled = false;
    }
}

// --- Event Listeners Setup ---
function setupEventListeners() {
    // Refresh button
    DOM.refreshBtn.addEventListener('click', fetchReleaseNotes);
    
    // Export Options
    if (DOM.exportFilteredBtn) {
        DOM.exportFilteredBtn.addEventListener('click', exportToCsv);
    }
    if (DOM.exportAllBtn) {
        DOM.exportAllBtn.addEventListener('click', exportAllToCsv);
    }
    
    // Clear All Filters Button
    if (DOM.clearAllFiltersBtn) {
        DOM.clearAllFiltersBtn.addEventListener('click', clearAllFilters);
    }
    
    // Mobile Navigation Toggle
    if (DOM.mobileMenuToggle) {
        const sidebar = document.querySelector('.sidebar');
        // Create dynamic mobile overlay if it doesn't exist
        let overlay = document.querySelector('.sidebar-overlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.className = 'sidebar-overlay';
            document.body.appendChild(overlay);
        }
        
        DOM.mobileMenuToggle.addEventListener('click', () => {
            sidebar.classList.toggle('active');
            overlay.classList.toggle('active');
        });
        
        overlay.addEventListener('click', () => {
            sidebar.classList.remove('active');
            overlay.classList.remove('active');
        });
        
        // Hide sidebar drawer when clicking date items on mobile
        DOM.dateList.addEventListener('click', (e) => {
            if (e.target.closest('.date-item') && window.innerWidth <= 900) {
                sidebar.classList.remove('active');
                overlay.classList.remove('active');
            }
        });
    }
    
    // Tweet preset formats
    document.querySelectorAll('.preset-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            applyTweetFormat(btn.getAttribute('data-preset'));
        });
    });

    // Theme toggle
    DOM.themeToggleBtn.addEventListener('click', () => {
        if (state.theme === 'dark') {
            document.body.classList.remove('dark-theme');
            document.body.classList.add('light-theme');
            state.theme = 'light';
            DOM.themeToggleBtn.querySelector('i').className = 'fa-solid fa-sun';
            DOM.themeToggleBtn.querySelector('span').textContent = 'Light Mode';
        } else {
            document.body.classList.remove('light-theme');
            document.body.classList.add('dark-theme');
            state.theme = 'dark';
            DOM.themeToggleBtn.querySelector('i').className = 'fa-solid fa-moon';
            DOM.themeToggleBtn.querySelector('span').textContent = 'Dark Mode';
        }
    });
    
    // Search input
    DOM.searchInput.addEventListener('input', (e) => {
        const val = e.target.value;
        state.activeFilters.search = val;
        
        if (val) {
            DOM.clearSearch.style.display = 'block';
        } else {
            DOM.clearSearch.style.display = 'none';
        }
        
        applyFilters();
    });
    
    // Clear search
    DOM.clearSearch.addEventListener('click', () => {
        DOM.searchInput.value = '';
        state.activeFilters.search = '';
        DOM.clearSearch.style.display = 'none';
        applyFilters();
    });
    
    // Category filters
    DOM.tagFilters.forEach(btn => {
        btn.addEventListener('click', () => {
            DOM.tagFilters.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            state.activeFilters.category = btn.getAttribute('data-type');
            applyFilters();
        });
    });
    
    // Modal close
    DOM.closeModalBtn.addEventListener('click', () => {
        DOM.tweetModal.classList.remove('active');
    });
    
    DOM.tweetModal.addEventListener('click', (e) => {
        if (e.target === DOM.tweetModal) {
            DOM.tweetModal.classList.remove('active');
        }
    });
    
    // Textarea input
    DOM.tweetTextarea.addEventListener('input', updateCharCounter);
    
    // Copy Tweet Button
    DOM.copyTweetBtn.addEventListener('click', () => {
        const text = DOM.tweetTextarea.value;
        navigator.clipboard.writeText(text).then(() => {
            showToast("Copied to clipboard!");
        }).catch(err => {
            console.error("Clipboard Copy Error:", err);
            showToast("Failed to copy text.", false);
        });
    });
    
    // Post Tweet Button (Actual X integration via web intent + mock success)
    DOM.postTweetBtn.addEventListener('click', () => {
        const text = DOM.tweetTextarea.value;
        const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        
        // Open Twitter Web Intent
        window.open(twitterUrl, '_blank', 'noopener,noreferrer');
        
        DOM.tweetModal.classList.remove('active');
        showToast("Opened Twitter web intent! Mock post simulated.");
    });
}

// --- Utility: Copy Note Card Text to Clipboard ---
window.copyNoteToClipboard = function(noteId) {
    const note = state.notes.find(n => n.id === noteId);
    if (!note) return;
    
    const textToCopy = `📢 BigQuery Update (${note.date}) [${note.originalType}]:\n${note.textContent}`;
    
    navigator.clipboard.writeText(textToCopy).then(() => {
        showToast("Card text copied to clipboard!");
    }).catch(err => {
        console.error("Failed to copy card text:", err);
        showToast("Failed to copy card text.", false);
    });
};

// --- Utility: Export Filtered Updates to CSV ---
function exportToCsv() {
    if (state.filteredNotes.length === 0) {
        showToast("No updates to export.", false);
        return;
    }
    
    let csvContent = "Date,Type,Description,Link\n";
    
    state.filteredNotes.forEach(note => {
        const dateVal = `"${note.date.replace(/"/g, '""')}"`;
        const typeVal = `"${note.originalType.replace(/"/g, '""')}"`;
        const descVal = `"${note.textContent.replace(/\s+/g, ' ').replace(/"/g, '""').trim()}"`;
        const linkVal = `"${note.link.replace(/"/g, '""')}"`;
        
        csvContent += `${dateVal},${typeVal},${descVal},${linkVal}\n`;
    });
    
    // Create blob and download link
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    
    let filename = "bigquery_release_notes";
    if (state.activeFilters.date !== 'all') {
        filename += `_${state.activeFilters.date.replace(/[^a-z0-9]/gi, '_').toLowerCase()}`;
    }
    if (state.activeFilters.category !== 'all') {
        filename += `_${state.activeFilters.category}`;
    }
    filename += ".csv";
    
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    showToast("Exported to CSV successfully!");
}

// --- Utility: Export All Updates to CSV ---
function exportAllToCsv() {
    if (state.notes.length === 0) {
        showToast("No updates to export.", false);
        return;
    }
    
    let csvContent = "Date,Type,Description,Link\n";
    
    state.notes.forEach(note => {
        const dateVal = `"${note.date.replace(/"/g, '""')}"`;
        const typeVal = `"${note.originalType.replace(/"/g, '""')}"`;
        const descVal = `"${note.textContent.replace(/\s+/g, ' ').replace(/"/g, '""').trim()}"`;
        const linkVal = `"${note.link.replace(/"/g, '""')}"`;
        
        csvContent += `${dateVal},${typeVal},${descVal},${linkVal}\n`;
    });
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", "bigquery_release_notes_all.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    showToast("Exported all updates successfully!");
}

// --- Utility: Click-to-Filter Badge ---
window.selectBadgeCategory = function(e, category) {
    if (e && e.stopPropagation) e.stopPropagation();
    
    // Update tag filters active class
    DOM.tagFilters.forEach(btn => {
        if (btn.getAttribute('data-type') === category) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
    
    state.activeFilters.category = category;
    applyFilters();
};

// --- Utility: Active Filters Bar Rendering ---
function updateActiveFiltersBar() {
    const bar = document.getElementById('activeFiltersBar');
    const list = document.getElementById('activeFiltersList');
    
    if (!bar || !list) return;
    
    list.innerHTML = '';
    let activeCount = 0;
    
    // Check Date filter
    if (state.activeFilters.date !== 'all') {
        activeCount++;
        createFilterPill(list, `Date: ${state.activeFilters.date}`, () => {
            selectDateFilter('all');
        });
    }
    
    // Check Category filter
    if (state.activeFilters.category !== 'all') {
        activeCount++;
        createFilterPill(list, `Type: ${state.activeFilters.category}`, () => {
            window.selectBadgeCategory(null, 'all');
        });
    }
    
    // Check Search filter
    if (state.activeFilters.search.trim() !== '') {
        activeCount++;
        const truncatedSearch = state.activeFilters.search.length > 15 
            ? state.activeFilters.search.substring(0, 12) + '...' 
            : state.activeFilters.search;
        createFilterPill(list, `Search: "${truncatedSearch}"`, () => {
            DOM.searchInput.value = '';
            state.activeFilters.search = '';
            DOM.clearSearch.style.display = 'none';
            applyFilters();
        });
    }
    
    if (activeCount > 0) {
        bar.style.display = 'flex';
    } else {
        bar.style.display = 'none';
    }
}

function createFilterPill(parent, text, onRemove) {
    const pill = document.createElement('div');
    pill.className = 'filter-pill';
    pill.innerHTML = `<span>${text}</span> <i class="fa-solid fa-xmark"></i>`;
    pill.addEventListener('click', onRemove);
    parent.appendChild(pill);
}

function clearAllFilters() {
    state.activeFilters.date = 'all';
    state.activeFilters.category = 'all';
    state.activeFilters.search = '';
    
    DOM.searchInput.value = '';
    DOM.clearSearch.style.display = 'none';
    
    DOM.tagFilters.forEach(b => {
        if (b.getAttribute('data-type') === 'all') b.classList.add('active');
        else b.classList.remove('active');
    });
    
    selectDateFilter('all');
}

// --- Utility: Apply Tweet Presets ---
function applyTweetFormat(presetType) {
    const note = state.activeTweetNote;
    if (!note) return;
    
    let rawText = note.textContent.replace(/\s+/g, ' ').trim();
    let formattedText = '';
    
    if (presetType === 'standard') {
        if (rawText.length > 180) rawText = rawText.substring(0, 177) + "...";
        formattedText = `📢 BigQuery Update (${note.date}):\n\n[${note.originalType}] ${rawText}\n\nRead more here: ${note.link}`;
    } else if (presetType === 'teaser') {
        if (rawText.length > 120) rawText = rawText.substring(0, 117) + "...";
        formattedText = `⚡ New BigQuery ${note.originalType} (${note.date}): ${rawText} ${note.link}`;
    } else if (presetType === 'pitch') {
        if (rawText.length > 150) rawText = rawText.substring(0, 147) + "...";
        formattedText = `🚀 BigQuery released a new ${note.originalType.toLowerCase()} on ${note.date}! Look at this:\n\n👉 ${rawText}\n\nCheck it out: ${note.link}`;
    }
    
    DOM.tweetTextarea.value = formattedText;
    updateCharCounter();
}

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
    fetchReleaseNotes();
});
