let games = [];
let editingGameId = null;

// DOM Elements
const gameGrid = document.getElementById('game-grid');
const searchInput = document.getElementById('search-input');
const modalOverlay = document.getElementById('modal-overlay');
const gameForm = document.getElementById('game-form');
const btnAddGame = document.getElementById('btn-add-game');
const btnCloseModal = document.getElementById('btn-close-modal');
const btnBrowseExe = document.getElementById('btn-browse-exe');
const btnBrowseImage = document.getElementById('btn-browse-image');
const btnDeleteGame = document.getElementById('btn-delete-game');

// Navigation
const navLibrary = document.getElementById('nav-library');
const libraryView = document.getElementById('library-view');
const detailsView = document.getElementById('game-details-view');
const btnBackToLibrary = document.getElementById('btn-back-to-library');

// Details View Elements
const detailsTitle = document.getElementById('details-title');
const detailsHero = document.getElementById('details-hero-image');
const detailsScreenshots = document.getElementById('details-screenshots');
const btnDetailsPlay = document.getElementById('btn-details-play');
const btnDetailsEdit = document.getElementById('btn-details-edit');

// Form Inputs
const inputTitle = document.getElementById('game-title-input');
const inputPath = document.getElementById('game-path-input');
const inputImage = document.getElementById('game-image-input');


// --- Initialization ---
async function init() {
  games = await window.electronAPI.getGames();
  renderGames(games);

  // Window Controls
  document.getElementById('win-min').onclick = () => window.electronAPI.windowControl('minimize');
  document.getElementById('win-max').onclick = () => window.electronAPI.windowControl('maximize');
  document.getElementById('win-close').onclick = () => window.electronAPI.windowControl('close');

  // Library Search
  searchInput.oninput = (e) => {
    const query = e.target.value.toLowerCase();
    renderGames(games.filter(g => g.title.toLowerCase().includes(query)));
  };

  btnDeleteGame.onclick = async () => {
    if (editingGameId && confirm('Are you sure you want to delete this game?')) {
        const currentGames = await window.electronAPI.getGames();
        const updatedGames = currentGames.filter(g => g.id !== editingGameId);
        const res = await window.electronAPI.saveGames(updatedGames);
        if (res.success) {
            closeModal();
            games = updatedGames; // Update local games array
            renderGames(games); // Re-render with updated games
            switchView('library');
        } else {
            alert('Error deleting game: ' + res.error);
        }
    }
  };

  // --- Core UI Logic ---
  btnAddGame.onclick = () => openModal();
  btnCloseModal.onclick = () => closeModal();
  btnBrowseExe.onclick = async () => { const p = await window.electronAPI.selectFile(); if (p) inputPath.value = p; };
  btnBrowseImage.onclick = async () => { const p = await window.electronAPI.selectImage(); if (p) inputImage.value = p; };
  btnBackToLibrary.onclick = () => switchView('library');
  navLibrary.onclick = () => switchView('library');

  gameForm.onsubmit = async (e) => {
    e.preventDefault();
    const newGame = { 
        id: editingGameId || Date.now().toString(), 
        title: inputTitle.value, 
        path: inputPath.value, 
        image: inputImage.value
    };
    
    if (editingGameId) {
        games = games.map(g => g.id === editingGameId ? newGame : g);
    } else {
        games.push(newGame);
    }

    await window.electronAPI.saveGames(games);
    renderGames(games);
    closeModal();
    if (editingGameId) {
        openGameDetails(newGame);
    }
  };

  initCoverSearch();
}

function switchView(view) {
    if (view === 'library') {
        libraryView.style.display = 'block';
        detailsView.style.display = 'none';
        navLibrary.classList.add('active');
    } else {
        libraryView.style.display = 'none';
        detailsView.style.display = 'block';
        navLibrary.classList.remove('active');
    }
}

async function openGameDetails(game) {
    switchView('details');
    detailsTitle.innerText = game.title;
    detailsHero.src = game.image || 'https://via.placeholder.com/1280x720';
    
    btnDetailsPlay.onclick = () => window.electronAPI.launchGame(game.path);
    btnDetailsEdit.onclick = () => openModal(game);

    // Reset sections
    detailsScreenshots.innerHTML = '<div class="loading-placeholder">Searching for media...</div>';
    
    try {
        const searchRes = await window.electronAPI.searchSteamGrid(game.title);
        if (searchRes.success && searchRes.data.length > 0) {
            const sgdbId = searchRes.data[0].id;
            
            // 1. Fetch Screenshots/Grids
            const gridsRes = await window.electronAPI.getSteamGridGrids(sgdbId);
            if (gridsRes.success && gridsRes.data.length > 0) {
                detailsScreenshots.innerHTML = '';
                gridsRes.data.slice(0, 6).forEach(grid => {
                    const item = document.createElement('div');
                    item.className = 'screenshot-item';
                    item.innerHTML = `<img src="${grid.url}">`;
                    item.onclick = () => { detailsHero.src = grid.url; };
                    detailsScreenshots.appendChild(item);
                });
            } else {
                detailsScreenshots.innerHTML = '<div class="loading-placeholder">No additional media found.</div>';
            }
        } else {
            detailsScreenshots.innerHTML = '<div class="loading-placeholder">No media found for this title.</div>';
        }
    } catch (err) {
        detailsScreenshots.innerHTML = '<div class="loading-placeholder">Error loading media.</div>';
        console.error(err);
    }
}

function renderGames(list) {
  gameGrid.innerHTML = list.length === 0 ? '<div style="grid-column:1/-1;text-align:center;padding:40px;color:var(--text-secondary);">No games found. Add some to get started!</div>' : '';
  list.forEach(g => {
    const card = document.createElement('div');
    card.className = 'game-card';
    card.innerHTML = `
      <img src="${g.image || 'https://via.placeholder.com/300x400'}" alt="${g.title}" onerror="this.src='https://via.placeholder.com/300x400'">
      <div class="game-info">
        <div class="game-title">${g.title}</div>
        <div class="game-actions">
            <button class="btn btn-primary btn-play">Play</button>
            <button class="btn btn-secondary btn-details" title="Details"><span class="material-icons-round">info</span></button>
            <button class="btn btn-edit"><span class="material-icons-round">edit</span></button>
        </div>
      </div>
    `;
    card.querySelector('.btn-play').onclick = (e) => { e.stopPropagation(); window.electronAPI.launchGame(g.path); };
    card.querySelector('.btn-edit').onclick = (e) => { e.stopPropagation(); openModal(g); };
    card.querySelector('.btn-details').onclick = (e) => { e.stopPropagation(); openGameDetails(g); };
    card.onclick = () => window.electronAPI.launchGame(g.path);
    gameGrid.appendChild(card);
  });
}


function openModal(game = null) { 
    modalOverlay.classList.add('active'); 
    if (game) {
        editingGameId = game.id;
        inputTitle.value = game.title;
        inputPath.value = game.path;
        inputImage.value = game.image;
        btnDeleteGame.style.display = 'block';
    } else {
        editingGameId = null;
        gameForm.reset();
        btnDeleteGame.style.display = 'none';
    }
}

function closeModal() { modalOverlay.classList.remove('active'); gameForm.reset(); }

function initCoverSearch() {
  const btn = document.getElementById('btn-search-cover');
  const container = document.getElementById('search-results-container');
  const results = document.getElementById('search-results');
  const status = document.getElementById('search-status');

  btn.onclick = async () => {
    const t = inputTitle.value.trim();
    if (!t) return;
    container.style.display = 'block';
    results.innerHTML = '';
    status.innerText = 'Searching SteamGridDB...';
    
    try {
      const res = await window.electronAPI.searchSteamGrid(t);
      if (res.success && res.data && res.data.length > 0) {
        status.innerText = 'Select Game:';
        res.data.forEach(game => {
          const d = document.createElement('div');
          d.className = 'game-item-search'; d.innerText = game.name;
          d.onclick = async () => {
            results.innerHTML = ''; status.innerText = 'Fetching covers...';
            try {
              const grids = await window.electronAPI.getSteamGridGrids(game.id);
              if (grids.success && grids.data && grids.data.length > 0) {
                status.innerText = 'Select a cover:';
                grids.data.forEach(grid => {
                  const img = document.createElement('div');
                  img.className = 'search-result-item'; img.innerHTML = `<img src="${grid.url}">`;
                  img.onclick = () => { inputImage.value = grid.url; container.style.display = 'none'; };
                  results.appendChild(img);
                });
              } else {
                status.innerText = 'No covers found for this game.';
              }
            } catch (err) {
              status.innerText = 'Error fetching covers.';
              console.error(err);
            }
          };
          results.appendChild(d);
        });
      } else {
        status.innerText = res.success ? 'No games found.' : 'Search failed: ' + (res.error || 'Unknown error');
      }
    } catch (err) {
      status.innerText = 'Error connecting to search service.';
      console.error(err);
    }
  };
}

init();


