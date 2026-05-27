let recitations = [];
let duas = [];
let favorites = JSON.parse(localStorage.getItem('favorites')) || [];

let currentPlaylist = [];
let currentTrackIndex = 0;
let isPlaying = false;
let globalActiveTrackId = null;
let isLooping = false;
let playbackSpeed = 1;
let pendingResumeTime = 0;

// DOM Elements
const audio = document.getElementById('audio-element');
const playPauseBtn = document.getElementById('play-pause-btn');
const prevBtn = document.getElementById('prev-btn');
const nextBtn = document.getElementById('next-btn');
const loopBtn = document.getElementById('loop-btn');
const speedBtn = document.getElementById('speed-btn');
const progressBar = document.getElementById('progress');
const progressContainer = document.getElementById('progress-container');
const currentTimeEl = document.getElementById('current-time');
const durationEl = document.getElementById('duration');
const trackNameEl = document.getElementById('track-name');
const volumeSlider = document.getElementById('volume-slider');
const playingIcon = document.querySelector('.playing-icon');
const playerContainer = document.getElementById('player-container');

const recitationsContainer = document.getElementById('recitations-playlist');
const duasContainer = document.getElementById('duas-playlist');
const favoritesContainer = document.getElementById('favorites-playlist');
const favoritesSection = document.getElementById('favorites');

const searchInput = document.getElementById('search-input');
const themeToggleBtn = document.getElementById('theme-toggle');

// Service Worker Registration
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(err => {
            console.log('Service Worker registration failed.', err);
        });
    });
}

// Fetch Data
function loadData() {
    try {
        recitations = siteData.recitations;
        duas = siteData.duas;
        initGrids();
        resumeLastSession();
    } catch (error) {
        console.error("Error loading data:", error);
    }
}

// Theme Management
function initTheme() {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
        document.body.classList.add('dark-mode');
        themeToggleBtn.innerHTML = '<i class="fas fa-sun"></i>';
    } else {
        document.body.classList.remove('dark-mode');
        themeToggleBtn.innerHTML = '<i class="fas fa-moon"></i>';
    }
}

themeToggleBtn.addEventListener('click', () => {
    document.body.classList.toggle('dark-mode');
    if (document.body.classList.contains('dark-mode')) {
        localStorage.setItem('theme', 'dark');
        themeToggleBtn.innerHTML = '<i class="fas fa-sun"></i>';
    } else {
        localStorage.setItem('theme', 'light');
        themeToggleBtn.innerHTML = '<i class="fas fa-moon"></i>';
    }
});

// Initialize Grids
function initGrids(filterText = '') {
    renderGrid(recitations, recitationsContainer, filterText);
    renderGrid(duas, duasContainer, filterText);
    renderFavorites(filterText);
}

function renderGrid(tracksArray, containerElement, filterText) {
    containerElement.innerHTML = '';
    
    const filteredTracks = tracksArray.filter(track => 
        track.title.toLowerCase().includes(filterText.toLowerCase())
    );

    if (filteredTracks.length === 0) {
        containerElement.innerHTML = '<p style="text-align:center; grid-column: 1 / -1; color: var(--text-muted);">لا توجد نتائج مطابقة</p>';
        return;
    }

    filteredTracks.forEach((track) => {
        const card = createCard(track, tracksArray);
        containerElement.appendChild(card);
    });
}

function renderFavorites(filterText = '') {
    const allTracks = [...recitations, ...duas];
    const favTracks = allTracks.filter(t => favorites.includes(t.id));
    
    const filteredTracks = favTracks.filter(track => 
        track.title.toLowerCase().includes(filterText.toLowerCase())
    );

    favoritesContainer.innerHTML = '';
    if (favTracks.length > 0) {
        favoritesSection.style.display = 'block';
    } else {
        favoritesSection.style.display = 'none';
    }

    if (filteredTracks.length === 0 && favTracks.length > 0) {
        favoritesContainer.innerHTML = '<p style="text-align:center; grid-column: 1 / -1; color: var(--text-muted);">لا توجد نتائج مطابقة في المفضلة</p>';
        return;
    }

    filteredTracks.forEach((track) => {
        const card = createCard(track, favTracks);
        favoritesContainer.appendChild(card);
    });
}

function createCard(track, currentContextPlaylist) {
    const isFav = favorites.includes(track.id);
    const card = document.createElement('div');
    card.classList.add('track-card');
    card.dataset.id = track.id;
    
    if (track.id === globalActiveTrackId) {
        card.classList.add('active');
    }

    card.innerHTML = `
        <div class="track-info">
            <h3>${track.title}</h3>
            <p>${track.subtitle}</p>
        </div>
        <div class="track-actions">
            <button class="action-btn share-btn" title="مشاركة" onclick="shareTrack(event, '${track.title}', '${track.src}')">
                <i class="fas fa-share-alt"></i>
            </button>
            <button class="action-btn fav-btn ${isFav ? 'active' : ''}" title="إضافة للمفضلة" onclick="toggleFavorite(event, '${track.id}')">
                <i class="${isFav ? 'fas' : 'far'} fa-heart"></i>
            </button>
            <a href="${track.src}" download="${track.title}.mp3" class="action-btn download-btn" title="تحميل" target="_blank" onclick="event.stopPropagation()">
                <i class="fas fa-download"></i>
            </a>
            <button class="action-btn play-icon-btn">
                <i class="fas ${track.id === globalActiveTrackId && isPlaying ? 'fa-pause' : 'fa-play'}"></i>
            </button>
        </div>
    `;
    
    card.addEventListener('click', () => {
        if (globalActiveTrackId === track.id && isPlaying) {
            pauseTrack();
        } else if (globalActiveTrackId === track.id && !isPlaying) {
            playTrack();
        } else {
            const index = currentContextPlaylist.findIndex(t => t.id === track.id);
            currentPlaylist = currentContextPlaylist; 
            loadTrack(index, track.id);
            playTrack();
        }
    });
    
    return card;
}

// Favorites Logic
window.toggleFavorite = (event, trackId) => {
    event.stopPropagation();
    const index = favorites.indexOf(trackId);
    if (index > -1) {
        favorites.splice(index, 1);
    } else {
        favorites.push(trackId);
    }
    localStorage.setItem('favorites', JSON.stringify(favorites));
    initGrids(searchInput.value); // Re-render to update UI
};

// Search Functionality
searchInput.addEventListener('input', (e) => {
    const text = e.target.value.trim();
    initGrids(text);
});

// Share Track
window.shareTrack = async (event, title, src) => {
    event.stopPropagation();
    if (navigator.share) {
        try {
            await navigator.share({
                title: 'استمع إلى ' + title,
                text: 'تلاوة خاشعة بصوت الشيخ أحمد السعيد مندور',
                url: window.location.href 
            });
        } catch (err) {
            console.log('Share failed:', err);
        }
    } else {
        // Fallback: Copy to clipboard
        navigator.clipboard.writeText(window.location.href);
        alert('تم نسخ رابط الموقع!');
    }
};

// Load Track
function loadTrack(index, trackId, resumeTime = 0) {
    currentTrackIndex = index;
    globalActiveTrackId = trackId;
    const track = currentPlaylist[index];
    
    audio.src = track.src;
    audio.playbackRate = playbackSpeed;
    pendingResumeTime = resumeTime;
    
    trackNameEl.textContent = track.title;
    
    playerContainer.classList.add('show');
    updateAllPlaylistsUI();
    updateMediaSession(track);
    
    // Save to local storage
    localStorage.setItem('lastTrackId', trackId);
}

// Resume Last Session
function resumeLastSession() {
    const lastTrackId = localStorage.getItem('lastTrackId');
    const lastTime = parseFloat(localStorage.getItem('lastTime')) || 0;
    
    if (lastTrackId) {
        const allTracks = [...recitations, ...duas];
        const trackIndex = allTracks.findIndex(t => t.id === lastTrackId);
        
        if (trackIndex > -1) {
            // We load it without playing, just restoring the state
            currentPlaylist = allTracks;
            loadTrack(trackIndex, lastTrackId, lastTime);
            // Restore volume
            const savedVolume = localStorage.getItem('volume');
            if (savedVolume !== null) {
                audio.volume = parseFloat(savedVolume);
                volumeSlider.value = savedVolume;
                updateVolumeIcon(savedVolume);
            }
        }
    }
}

// Media Session API
function updateMediaSession(track) {
    if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
            title: track.title,
            artist: track.artist || 'أحمد السعيد مندور',
            album: track.subtitle || 'تلاوات وأدعية',
            artwork: [
                { src: 'https://via.placeholder.com/512x512/145e3f/c4a47c?text=Quran', sizes: '512x512', type: 'image/png' }
            ]
        });

        navigator.mediaSession.setActionHandler('play', () => playTrack());
        navigator.mediaSession.setActionHandler('pause', () => pauseTrack());
        navigator.mediaSession.setActionHandler('previoustrack', () => prevBtn.click());
        navigator.mediaSession.setActionHandler('nexttrack', () => nextBtn.click());
    }
}

// Update Playlist UI
function updateAllPlaylistsUI() {
    document.querySelectorAll('.track-card').forEach((card) => {
        const icon = card.querySelector('.play-icon-btn i');
        if(!icon) return;

        if (card.dataset.id === globalActiveTrackId) {
            card.classList.add('active');
            if(isPlaying) {
                icon.classList.remove('fa-play');
                icon.classList.add('fa-pause');
            } else {
                icon.classList.remove('fa-pause');
                icon.classList.add('fa-play');
            }
        } else {
            card.classList.remove('active');
            icon.classList.remove('fa-pause');
            icon.classList.add('fa-play');
        }
    });
}

// Play Track
function playTrack() {
    isPlaying = true;
    audio.play();
    playPauseBtn.innerHTML = '<i class="fas fa-pause"></i>';
    playingIcon.classList.add('active');
    updateAllPlaylistsUI();
}

// Pause Track
function pauseTrack() {
    isPlaying = false;
    audio.pause();
    playPauseBtn.innerHTML = '<i class="fas fa-play"></i>';
    playingIcon.classList.remove('active');
    updateAllPlaylistsUI();
}

// Play/Pause toggle
playPauseBtn.addEventListener('click', () => {
    if(!audio.src || audio.src === window.location.href) {
        if(recitations.length > 0) {
            currentPlaylist = recitations;
            loadTrack(0, recitations[0].id);
            playTrack();
        }
    } else if (isPlaying) {
        pauseTrack();
    } else {
        playTrack();
    }
});

// Previous Track
prevBtn.addEventListener('click', () => {
    if(currentPlaylist.length === 0) return;
    let newIndex = currentTrackIndex - 1;
    if (newIndex < 0) {
        newIndex = currentPlaylist.length - 1;
    }
    loadTrack(newIndex, currentPlaylist[newIndex].id);
    playTrack();
});

// Next Track
nextBtn.addEventListener('click', () => {
    if(currentPlaylist.length === 0) return;
    let newIndex = currentTrackIndex + 1;
    if (newIndex > currentPlaylist.length - 1) {
        newIndex = 0;
    }
    loadTrack(newIndex, currentPlaylist[newIndex].id);
    playTrack();
});

// Loop Control
loopBtn.addEventListener('click', () => {
    isLooping = !isLooping;
    audio.loop = isLooping;
    loopBtn.classList.toggle('active', isLooping);
});

// Speed Control
speedBtn.addEventListener('click', () => {
    if (playbackSpeed === 1) {
        playbackSpeed = 1.25;
    } else if (playbackSpeed === 1.25) {
        playbackSpeed = 1.5;
    } else if (playbackSpeed === 1.5) {
        playbackSpeed = 2;
    } else {
        playbackSpeed = 1;
    }
    audio.playbackRate = playbackSpeed;
    speedBtn.textContent = playbackSpeed + 'x';
    speedBtn.classList.toggle('active', playbackSpeed !== 1);
});

// Update Progress Bar & Save Time
audio.addEventListener('timeupdate', (e) => {
    const { duration, currentTime } = e.srcElement;
    
    if(duration) {
        const progressPercent = (currentTime / duration) * 100;
        progressBar.style.width = `${progressPercent}%`;
        
        currentTimeEl.textContent = formatTime(currentTime);
        durationEl.textContent = formatTime(duration);
        
        // Save time locally every few seconds
        if (Math.floor(currentTime) % 5 === 0) {
            localStorage.setItem('lastTime', currentTime);
        }
    }
});

audio.addEventListener('loadedmetadata', () => {
    durationEl.textContent = formatTime(audio.duration);
    if (pendingResumeTime > 0) {
        audio.currentTime = pendingResumeTime;
        pendingResumeTime = 0;
    }
});

function formatTime(time) {
    if (isNaN(time)) return "00:00";
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes < 10 ? '0' + minutes : minutes}:${seconds < 10 ? '0' + seconds : seconds}`;
}

progressContainer.addEventListener('click', (e) => {
    const width = progressContainer.clientWidth;
    const rect = progressContainer.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    
    const duration = audio.duration;
    if(duration) {
        audio.currentTime = (clickX / width) * duration;
    }
});

// Volume Control
function updateVolumeIcon(vol) {
    const volumeIcon = document.getElementById('volume-icon');
    if (vol == 0) {
        volumeIcon.className = 'fas fa-volume-mute';
    } else if (vol < 0.5) {
        volumeIcon.className = 'fas fa-volume-down';
    } else {
        volumeIcon.className = 'fas fa-volume-up';
    }
}

volumeSlider.addEventListener('input', (e) => {
    audio.volume = e.target.value;
    localStorage.setItem('volume', audio.volume);
    updateVolumeIcon(audio.volume);
});

audio.addEventListener('ended', () => {
    if (!isLooping) {
        nextBtn.click();
    }
});

// Timer Logic
const timerBtn = document.getElementById('timer-btn');
const timerMenu = document.getElementById('timer-menu');
let sleepTimer = null;

if (timerBtn && timerMenu) {
    timerBtn.addEventListener('click', () => {
        timerMenu.classList.toggle('show');
    });

    document.addEventListener('click', (e) => {
        if (!timerBtn.contains(e.target) && !timerMenu.contains(e.target)) {
            timerMenu.classList.remove('show');
        }
    });

    document.querySelectorAll('.timer-option').forEach(option => {
        option.addEventListener('click', (e) => {
            const mins = parseInt(e.target.dataset.time);
            timerMenu.classList.remove('show');
            
            if (sleepTimer) {
                clearTimeout(sleepTimer);
                sleepTimer = null;
            }
            
            if (mins > 0) {
                timerBtn.classList.add('active');
                timerBtn.style.color = '#e74c3c';
                alert(`تم ضبط مؤقت النوم على ${mins} دقيقة.`);
                sleepTimer = setTimeout(() => {
                    pauseTrack();
                    timerBtn.classList.remove('active');
                    timerBtn.style.color = '';
                    alert('انتهى المؤقت وتم إيقاف التلاوة.');
                }, mins * 60 * 1000);
            } else {
                timerBtn.classList.remove('active');
                timerBtn.style.color = '';
                alert('تم إلغاء مؤقت النوم.');
            }
        });
    });
}

// Initialize on load
initTheme();
loadData(); // This handles initGrids() after fetching JSON
