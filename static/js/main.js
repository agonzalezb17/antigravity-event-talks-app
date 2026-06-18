// Global Application State
let releaseNotes = [];
let filteredNotes = [];
let activeFilter = 'all';
let searchQuery = '';

// DOM Elements
const feedContainer = document.getElementById('feed-container');
const emptyState = document.getElementById('empty-state');
const searchInput = document.getElementById('search-input');
const clearSearchBtn = document.getElementById('clear-search');
const filterTags = document.querySelectorAll('.filter-tag');
const refreshBtn = document.getElementById('refresh-btn');
const refreshIcon = document.getElementById('refresh-icon');

// Stats Elements
const totalCountEl = document.getElementById('total-count');
const featureCountEl = document.getElementById('feature-count');
const issueCountEl = document.getElementById('issue-count');
const breakingCountEl = document.getElementById('breaking-count');

// Dialog / Modal Elements
const tweetDialog = document.getElementById('tweet-dialog');
const closeDialogBtn = document.getElementById('close-dialog-btn');
const dialogBadge = document.getElementById('dialog-badge');
const dialogDate = document.getElementById('dialog-date');
const dialogSourceText = document.getElementById('dialog-source-text');
const tweetTextarea = document.getElementById('tweet-textarea');
const charCurrent = document.getElementById('char-current');
const copyBtn = document.getElementById('copy-btn');
const postBtn = document.getElementById('post-btn');
const hashtagChips = document.querySelectorAll('.hashtag-chip');

// Toast Notification
const toast = document.getElementById('toast');
const toastMessage = document.getElementById('toast-message');

/* ==========================================================================
   INITIALIZATION & EVENT LISTENERS
   ========================================================================== */
document.addEventListener('DOMContentLoaded', () => {
    // Initialize Lucide icons
    lucide.createIcons();
    
    // Fetch initial data
    fetchReleaseNotes();
    
    // Refresh button event
    refreshBtn.addEventListener('click', fetchReleaseNotes);
    
    // Search inputs events
    searchInput.addEventListener('input', handleSearch);
    clearSearchBtn.addEventListener('click', clearSearch);
    
    // Filter tags events
    filterTags.forEach(tag => {
        tag.addEventListener('click', () => handleFilter(tag));
    });
    
    // Reset filters empty state button
    document.getElementById('reset-filters-btn').addEventListener('click', resetFilters);
    
    // Dialog Event Listeners
    closeDialogBtn.addEventListener('click', () => tweetDialog.close());
    
    // Close dialog when clicking outside of it (Light Dismiss)
    tweetDialog.addEventListener('click', (e) => {
        const dialogDimensions = tweetDialog.getBoundingClientRect();
        if (
            e.clientX < dialogDimensions.left ||
            e.clientX > dialogDimensions.right ||
            e.clientY < dialogDimensions.top ||
            e.clientY > dialogDimensions.bottom
        ) {
            tweetDialog.close();
        }
    });
    
    // Textarea input event for character counting
    tweetTextarea.addEventListener('input', updateCharCount);
    
    // Hashtag chips events
    hashtagChips.forEach(chip => {
        chip.addEventListener('click', () => toggleHashtag(chip));
    });
    
    // Copy and Post button events
    copyBtn.addEventListener('click', copyTweetText);
    postBtn.addEventListener('click', postToTwitter);
});

/* ==========================================================================
   DATA FETCHING & STATE MANAGEMENT
   ========================================================================== */
async function fetchReleaseNotes() {
    // Show loading spinner
    refreshIcon.classList.add('spinning');
    refreshBtn.disabled = true;
    
    // Show loading skeletons
    renderSkeletons();
    
    try {
        const response = await fetch('/api/release-notes');
        if (!response.ok) throw new Error('Network response was not ok');
        
        releaseNotes = await response.json();
        
        // Remove loading state
        refreshIcon.classList.remove('spinning');
        refreshBtn.disabled = false;
        
        // Update dashboard stats
        updateStats();
        
        // Apply current filters
        applyFiltersAndSearch();
        
    } catch (error) {
        console.error('Error fetching release notes:', error);
        showToast('Failed to load release notes. Please try again.', true);
        
        // Disable loading state
        refreshIcon.classList.remove('spinning');
        refreshBtn.disabled = false;
        feedContainer.innerHTML = `<p class="error-text">Failed to load updates. Check server console.</p>`;
    }
}

/* ==========================================================================
   RENDER FUNCTIONS
   ========================================================================== */
function renderSkeletons() {
    feedContainer.innerHTML = `
        <div class="skeleton-card"></div>
        <div class="skeleton-card"></div>
        <div class="skeleton-card"></div>
        <div class="skeleton-card"></div>
        <div class="skeleton-card"></div>
        <div class="skeleton-card"></div>
    `;
    emptyState.style.display = 'none';
}

function renderReleaseNotes(notes) {
    feedContainer.innerHTML = '';
    
    if (notes.length === 0) {
        emptyState.style.display = 'block';
        return;
    }
    
    emptyState.style.display = 'none';
    
    notes.forEach(note => {
        const card = document.createElement('article');
        card.className = 'feed-card';
        
        // Set inline styles for accent coloring based on note type
        const typeStyle = getNoteTypeStyles(note.type);
        card.setAttribute('style', `--card-accent: ${typeStyle.accent}; --badge-bg: ${typeStyle.badgeBg}`);
        
        card.innerHTML = `
            <div class="badge-row">
                <span class="badge">${note.type}</span>
                <span class="date-text">${note.date}</span>
            </div>
            <div class="card-body">
                ${note.html}
            </div>
            <div class="card-footer">
                <button class="btn btn-twitter share-btn" aria-label="Share on X">
                    <i data-lucide="twitter"></i>
                    <span>Share on X</span>
                </button>
            </div>
        `;
        
        // Bind click event to Share button
        card.querySelector('.share-btn').addEventListener('click', () => {
            openShareDialog(note);
        });
        
        feedContainer.appendChild(card);
    });
    
    // Re-initialize lucide icons for newly rendered dynamic elements
    lucide.createIcons();
}

function getNoteTypeStyles(type) {
    const formattedType = type.toLowerCase();
    switch (formattedType) {
        case 'feature':
            return { accent: 'var(--color-feature)', badgeBg: 'linear-gradient(135deg, var(--color-feature), #059669)' };
        case 'announcement':
            return { accent: 'var(--color-announcement)', badgeBg: 'linear-gradient(135deg, var(--color-announcement), #7c3aed)' };
        case 'issue':
            return { accent: 'var(--color-issue)', badgeBg: 'linear-gradient(135deg, var(--color-issue), #ea580c)' };
        case 'change':
            return { accent: 'var(--color-change)', badgeBg: 'linear-gradient(135deg, var(--color-change), #ca8a04)' };
        case 'breaking':
            return { accent: 'var(--color-breaking)', badgeBg: 'linear-gradient(135deg, var(--color-breaking), #dc2626)' };
        default:
            return { accent: 'var(--color-general)', badgeBg: 'linear-gradient(135deg, var(--color-general), #4b5563)' };
    }
}

/* ==========================================================================
   FILTERING & SEARCHING
   ========================================================================== */
function handleSearch(e) {
    searchQuery = e.target.value.trim().toLowerCase();
    
    // Show/hide clear button
    if (searchQuery.length > 0) {
        clearSearchBtn.style.display = 'block';
    } else {
        clearSearchBtn.style.display = 'none';
    }
    
    applyFiltersAndSearch();
}

function clearSearch() {
    searchInput.value = '';
    searchQuery = '';
    clearSearchBtn.style.display = 'none';
    applyFiltersAndSearch();
}

function handleFilter(selectedTag) {
    // Toggle active classes
    filterTags.forEach(tag => tag.classList.remove('active'));
    selectedTag.classList.add('active');
    
    activeFilter = selectedTag.getAttribute('data-type');
    applyFiltersAndSearch();
}

function resetFilters() {
    // Reset search
    searchInput.value = '';
    searchQuery = '';
    clearSearchBtn.style.display = 'none';
    
    // Reset active category tag
    filterTags.forEach(tag => {
        if (tag.getAttribute('data-type') === 'all') {
            tag.classList.add('active');
        } else {
            tag.classList.remove('active');
        }
    });
    
    activeFilter = 'all';
    applyFiltersAndSearch();
}

function applyFiltersAndSearch() {
    filteredNotes = releaseNotes.filter(note => {
        // Category Filter match
        const matchesCategory = (activeFilter === 'all') || (note.type.toLowerCase() === activeFilter.toLowerCase());
        
        // Search query match
        const matchesSearch = !searchQuery || 
            note.date.toLowerCase().includes(searchQuery) ||
            note.type.toLowerCase().includes(searchQuery) ||
            note.text.toLowerCase().includes(searchQuery);
            
        return matchesCategory && matchesSearch;
    });
    
    renderReleaseNotes(filteredNotes);
}

function updateStats() {
    totalCountEl.textContent = releaseNotes.length;
    
    const features = releaseNotes.filter(n => n.type.toLowerCase() === 'feature').length;
    const issues = releaseNotes.filter(n => n.type.toLowerCase() === 'issue').length;
    const breaking = releaseNotes.filter(n => n.type.toLowerCase() === 'breaking').length;
    
    featureCountEl.textContent = features;
    issueCountEl.textContent = issues;
    breakingCountEl.textContent = breaking;
}

/* ==========================================================================
   TWEET DIALOG LOGIC
   ========================================================================== */
function openShareDialog(note) {
    // Set dialog header elements
    dialogDate.textContent = note.date;
    dialogBadge.textContent = note.type;
    
    // Apply styling to the badge in the dialog
    const typeStyle = getNoteTypeStyles(note.type);
    dialogBadge.style.background = typeStyle.badgeBg;
    
    // Set source text
    dialogSourceText.textContent = note.text;
    
    // Reset hashtag chips selection
    hashtagChips.forEach(chip => chip.classList.remove('selected'));
    
    // Pre-draft the tweet content
    // We aim for approx 220 chars to leave space for hashtags and link
    const headerStr = `🚀 BigQuery ${note.type} (${note.date}): `;
    const baseTags = " #BigQuery #GCP";
    
    // Available remaining characters for the main body snippet
    const maxSnippetLen = 280 - headerStr.length - baseTags.length - 4; // safety margin
    
    let snippet = note.text;
    if (snippet.length > maxSnippetLen) {
        snippet = snippet.slice(0, maxSnippetLen - 3) + "...";
    }
    
    // Set the value in the text area
    tweetTextarea.value = `${headerStr}${snippet}${baseTags}`;
    
    // Highlight default tags as selected in helper
    hashtagChips.forEach(chip => {
        const tag = chip.getAttribute('data-tag');
        if (tweetTextarea.value.includes(tag)) {
            chip.classList.add('selected');
        }
    });
    
    // Update count display
    updateCharCount();
    
    // Show Dialog
    tweetDialog.showModal();
}

function updateCharCount() {
    const count = tweetTextarea.value.length;
    charCurrent.textContent = count;
    
    // Color indicators based on char count
    if (count > 280) {
        charCurrent.className = 'danger';
        postBtn.disabled = true;
    } else if (count > 250) {
        charCurrent.className = 'warning';
        postBtn.disabled = false;
    } else {
        charCurrent.className = '';
        postBtn.disabled = false;
    }
}

function toggleHashtag(chip) {
    const tag = chip.getAttribute('data-tag');
    let text = tweetTextarea.value;
    
    if (chip.classList.contains('selected')) {
        // Remove hashtag
        chip.classList.remove('selected');
        // Replace tag with empty space, cleaning up duplicates
        text = text.replace(new RegExp(`\\s*${tag}`, 'g'), '');
    } else {
        // Add hashtag
        chip.classList.add('selected');
        text = text.trim() + ` ${tag}`;
    }
    
    tweetTextarea.value = text;
    updateCharCount();
}

function copyTweetText() {
    tweetTextarea.select();
    navigator.clipboard.writeText(tweetTextarea.value)
        .then(() => {
            showToast('Post copied to clipboard!');
        })
        .catch(err => {
            console.error('Could not copy text: ', err);
            showToast('Failed to copy text', true);
        });
}

function postToTwitter() {
    const tweetText = encodeURIComponent(tweetTextarea.value);
    const twitterUrl = `https://twitter.com/intent/tweet?text=${tweetText}`;
    window.open(twitterUrl, '_blank', 'noopener,noreferrer');
}

/* ==========================================================================
   TOAST NOTIFICATION
   ========================================================================== */
function showToast(message, isError = false) {
    toastMessage.textContent = message;
    
    if (isError) {
        toast.style.backgroundColor = 'var(--color-breaking)';
    } else {
        toast.style.backgroundColor = 'rgba(16, 185, 129, 0.95)';
    }
    
    toast.classList.add('show');
    
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}
