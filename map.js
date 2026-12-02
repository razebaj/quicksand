class MapRenderer {
    constructor() {
        this.canvas = document.getElementById('mapCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.objects = [];
        this.filteredObjects = [];
        this.zoom = 1.0;
        this.offsetX = 0;
        this.offsetY = 0;
        this.isDragging = false;
        this.lastX = 0;
        this.lastY = 0;
        this.playerFilter = '';
        this.cellSize = 16;
        this.mapSize = 999;
        this.maxObjects = Infinity;
        this.images = {};
        this.imagesLoaded = false;
        this.imagesPath = 'images/';
        this.selectedObject = null;
        this.hoveredObject = null;
        this.selectedPlayers = new Set();
        this.selectedAlliances = new Set();
        this.filteredPlayers = new Set();
        this.currentFilter = 'all';
        this.allianceFilter = '';
        this.ratingFilter = 0;
        this.alliances = new Map();
        this.playerAlliances = new Map();
        this.playerRatings = new Map();
        this.warMode = false;
        this.allianceColors = new Map();
        this.castlePanel = document.getElementById('castleInfoPanel');
        this.currentTab = 'map';
        this.domainsManager = null;
        this.highlightedDomains = new Set();
        this.autoSave = true;
        this.showLabels = true;
        this.objectSize = 16;
        this.loadingProgress = 0;
        this.totalObjects = 0;
		this.warGroupA = new Set();
		this.warGroupB = new Set();
		this.showNearestCastlesMode = false;
        this.imageMap = {
            '444': 'b_56.png', // Заброшенный замок
            'player': 'b_59.png', // Игрок
            '2': 'b_60.png', // Древесный оазис
            '3': 'b_61.png', // Каменный оазис
            '1': 'b_63.png', // Железный оазис
            '4': 'b_62.png', // Пищевой оазис
            '5': 'b_64.png', // Смешанный оазис
            '485': 'b_66.png', // Пещера ужаса
            '446': 'b_67.png', // Анархисты
            '441': 'b_100.png', // Храм проклятых
            '447': 'b_101.png', // Древние руины
            '442': 'b_102.png', // Поле брани
            '443': 'b_103.png', // Гиблая долина
            '445': 'b_109.png', // Лагерь археологов
            '448': 'enerjy.png' // Источник энергии
        };
        
        this.typeNames = {
            '444': 'Заброшенный замок',
            'player': 'Игрок',
            '2': 'Древесный оазис',
            '3': 'Каменный оазис',
            '1': 'Железный оазис',
            '4': 'Пищевой оазис',
            '5': 'Смешанный оазис',
            '485': 'Пещера ужаса',
            '446': 'Анархисты',
            '441': 'Храм проклятых',
            '447': 'Древние руины',
            '442': 'Поле брани',
            '443': 'Гиблая долина',
            '445': 'Лагерь археологов',
            '448': 'Источник энергии'
        };
        this.setupMobileNavigation();
	    
        this.init();
    }
    
    async init() {
        this.resizeCanvas();
        await this.loadImages();
        this.loadSettings();
        await this.loadState();
        this.ready = true;
        this.setupEventListeners();
        this.setupUIListeners();
        this.initAlliances();
        this.initDomains();
        this.updateWarGroupsUI();
        this.updateAllianceSelectList();
        this.animate();
        
        setTimeout(() => {
            const overlay = document.getElementById('loadingOverlay');
            if (overlay) overlay.style.display = 'none';
        }, 500);
    }
    
    resizeCanvas() {
        const container = this.canvas.parentElement;
        this.canvas.width = container.clientWidth;
        this.canvas.height = container.clientHeight;
        this.centerMap();
    }
    
    async loadImages() {
        const imagePromises = [this.loadBackground()];
        
        for (const [type, filename] of Object.entries(this.imageMap)) {
            const img = new Image();
            const promise = new Promise((resolve, reject) => {
                img.onload = () => {
                    this.images[type] = img;
                    console.log(`Загружено изображение: ${filename}`);
                    resolve();
                };
                img.onerror = () => {
                    console.warn(`Не удалось загрузить изображение: ${filename}`);
                    this.images[type] = null;
                    resolve();
                };
            });
            
            img.src = this.imagesPath + filename;
            imagePromises.push(promise);
        }
        
        await Promise.all(imagePromises);
        this.imagesLoaded = true;
        console.log(`Загружено ${Object.keys(this.images).length} изображений`);
    }
    
setupEventListeners() {
    this.canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
        const rect = this.canvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;
        this.zoomAt(zoomFactor, mouseX, mouseY);
    });
    let pressX, pressY, mouseMoved;
    this.canvas.addEventListener('mousedown', (e) => {
        this.isDragging = true;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        pressX = e.clientX;
        pressY = e.clientY;
        mouseMoved = false;
        this.canvas.style.cursor = 'grabbing';
    });
    this.canvas.addEventListener('mousemove', (e) => {
        const rect = this.canvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;
        this.updateCoordinates(mouseX, mouseY);
        this.hoveredObject = this.findObjectAt(mouseX, mouseY);
        if (this.isDragging) {
            mouseMoved ||= Math.hypot(e.clientX - pressX, e.clientY - pressY) > 5;
            const deltaX = e.clientX - this.lastX;
            const deltaY = e.clientY - this.lastY;
            this.offsetX += deltaX;
            this.offsetY += deltaY;
            this.lastX = e.clientX;
            this.lastY = e.clientY;
            if (this.autoSave) this.saveState();
        }
    });
    
    this.canvas.addEventListener('mouseup', (e) => {
        const clicked = this.isDragging && !mouseMoved && Math.hypot(e.clientX - pressX, e.clientY - pressY) <= 5;
        this.isDragging = false;
        this.canvas.style.cursor = this.hoveredObject ? 'pointer' : 'grab';
        if (clicked) {
            const rect = this.canvas.getBoundingClientRect();
            const mouseX = e.clientX - rect.left;
            const mouseY = e.clientY - rect.top;
            const obj = this.findObjectAt(mouseX, mouseY);
            if (obj) this.onObjectClick(obj, e);
        }
    });
    
    this.canvas.addEventListener('mouseleave', () => {
        this.isDragging = false;
        this.canvas.style.cursor = 'grab';
        this.hoveredObject = null;
    });
    
    let touchStartX = 0, touchStartY = 0, touchMoved = false;
    let lastTouchDistance = 0;
    
    this.canvas.addEventListener('touchstart', (e) => {
        e.preventDefault();
        const rect = this.canvas.getBoundingClientRect();
        touchMoved = e.touches.length > 1;
        
        if (e.touches.length === 1) {
            this.isDragging = true;
            this.lastX = e.touches[0].clientX;
            this.lastY = e.touches[0].clientY;
            touchStartX = e.touches[0].clientX - rect.left;
            touchStartY = e.touches[0].clientY - rect.top;
        } else if (e.touches.length === 2) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            lastTouchDistance = Math.sqrt(dx * dx + dy * dy);
        }
    });
    
    this.canvas.addEventListener('touchmove', (e) => {
        e.preventDefault();
        touchMoved = true;
        
        if (e.touches.length === 1 && this.isDragging) {
            const deltaX = e.touches[0].clientX - this.lastX;
            const deltaY = e.touches[0].clientY - this.lastY;
            this.offsetX += deltaX;
            this.offsetY += deltaY;
            this.lastX = e.touches[0].clientX;
            this.lastY = e.touches[0].clientY;
            if (this.autoSave) this.saveState();
        } else if (e.touches.length === 2) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            const distance = Math.sqrt(dx * dx + dy * dy);
            if (lastTouchDistance > 0) {
                const zoomFactor = distance / lastTouchDistance;
                const rect = this.canvas.getBoundingClientRect();
                const centerX = (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left;
                const centerY = (e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top;
                this.zoomAt(zoomFactor, centerX, centerY);
            }
            lastTouchDistance = distance;
        }
    });
    
    this.canvas.addEventListener('touchend', (e) => {
        e.preventDefault();
        this.isDragging = false;
        
        if (!touchMoved && e.touches.length === 0) {
            const obj = this.findObjectAt(touchStartX, touchStartY);
            if (obj) this.onObjectClick(obj, { ctrlKey: false, metaKey: false });
        }
        
        touchStartX = 0;
        touchStartY = 0;
        touchMoved = e.touches.length > 0;
        lastTouchDistance = 0;
    });
    
    this.canvas.addEventListener('touchcancel', (e) => {
        this.isDragging = false;
    });
    
    document.getElementById('zoomIn').addEventListener('click', () => this.zoomIn());
    document.getElementById('zoomOut').addEventListener('click', () => this.zoomOut());
    document.getElementById('fitMap').addEventListener('click', () => {
        this.zoom = this.fitZoom();
        this.centerMap();
    });
    document.getElementById('centerMap').addEventListener('click', () => this.centerMap());
}
    
setupUIListeners() {
    document.querySelectorAll('.tab-button').forEach(button => {
        button.addEventListener('click', (e) => {
            const tab = e.target.getAttribute('data-tab');
            this.switchTab(tab);
        });
    });
    
    document.getElementById('nearestCastlesMode').addEventListener('change', (e) => {
        this.showNearestCastlesMode = e.target.checked;
        if (this.showNearestCastlesMode) {
            this.findNearestCastles();
        } else {
            this.highlightedCastles?.clear();
            this.applyFilters();
        }
    });

    document.getElementById('findNearestCastles').addEventListener('click', () => {
        if (this.selectedAlliances.size === 0 && this.warGroupA.size === 0 && this.warGroupB.size === 0) {
            this.showNotification('Сначала выберите альянсы или настройте группы в режиме войны', 'warning');
            return;
        }
        this.findNearestCastles();
    });
    
    document.getElementById('loadData').addEventListener('click', () => this.loadFromFile());
    document.getElementById('clearMap').addEventListener('click', () => this.clearMap());
    
    document.getElementById('clearHighlights').addEventListener('click', () => this.clearHighlights());
    document.getElementById('filterType').addEventListener('change', (e) => {
        this.currentFilter = e.target.value;
        this.applyFilters();
    });
    
    document.getElementById('filterAlliance').addEventListener('input', (e) => {
        this.allianceFilter = e.target.value.toLowerCase();
        this.applyFilters();
    });
    
    document.getElementById('filterRating').addEventListener('input', (e) => {
        this.ratingFilter = parseInt(e.target.value) || 0;
        this.applyFilters();
    });
    
    document.getElementById('maxObjects').addEventListener('input', (e) => {
        this.maxObjects = Math.max(1, parseInt(e.target.value) || Infinity);
        this.applyFilters();
    });
    
    document.getElementById('filterPlayer').addEventListener('input', (e) => {
        this.playerFilter = e.target.value.trim().toLowerCase();
        this.applyFilters();
    });
    
    document.getElementById('selectAllAlliances').addEventListener('click', () => {
        this.selectAllAlliances();
    });
    
    document.getElementById('deselectAllAlliances').addEventListener('click', () => {
        this.deselectAllAlliances();
    });
    
    document.getElementById('allianceFilter').addEventListener('input', (e) => {
        this.filterAlliances(e.target.value);
    });
    
    document.getElementById('playerFilter').addEventListener('input', (e) => {
        this.filterAlliancesByPlayer(e.target.value);
    });
    
    document.getElementById('warMode').addEventListener('change', (e) => {
        this.warMode = e.target.checked;
        const warGroupsPanel = document.getElementById('warGroupsPanel');
        if (warGroupsPanel) {
            warGroupsPanel.style.display = this.warMode ? 'block' : 'none';
        }
        
        if (!this.warMode) {
            this.warGroupA.clear();
            this.warGroupB.clear();
            this.allianceColors.clear();
            this.updateWarGroupsUI();
        } else {
            this.updateAllianceSelectList();
        }
        
        this.applyFilters();
    });
    
    document.getElementById('copyCoordinates').addEventListener('click', () => {
        this.copyAllDomainsCoordinates();
    });
    
    document.getElementById('findNearestDomains').addEventListener('click', () => {
        this.findNearestDomains();
    });
    
    document.getElementById('domainType').addEventListener('change', () => {
        this.updateDomainsList();
    });
    
    document.getElementById('closeModal').addEventListener('click', () => {
        this.hideModal();
    });
    
    document.getElementById('copyCoords').addEventListener('click', () => {
        this.copyCoordinates();
    });
    
    document.getElementById('goToLocation').addEventListener('click', () => {
        this.goToSelectedLocation();
    });
    
    const modal = document.getElementById('objectModal');
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.classList.remove('active');
            }
        });
    }
   
    const closeAttackersBtn = document.getElementById('closeAttackersPanel');
    if (closeAttackersBtn) {
        closeAttackersBtn.addEventListener('click', () => {
            const panel = document.getElementById('castleInfoPanel');
            if (panel) panel.style.display = 'none';
        });
    }
}

updateAllianceSelectList() {
    const select = document.getElementById('allianceToAdd');
    if (!select) return;
    
    let html = '<option value="">Выбрать альянс для добавления</option>';
    
    this.alliances.forEach((alliance, name) => {
        const inGroupA = this.warGroupA.has(name);
        const inGroupB = this.warGroupB.has(name);
        let status = '';
        if (inGroupA) status = ' (в Стороне А)';
        if (inGroupB) status = ' (в Стороне Б)';
        
        html += `<option value="${this.escapeHtml(name)}" ${(inGroupA || inGroupB) ? 'disabled' : ''}>
            ${this.escapeHtml(name)} (${alliance.castleCount} замков)${status}
        </option>`;
    });
    
    select.innerHTML = html;
}

addAllianceToWarGroup(group) {
    const select = document.getElementById('allianceToAdd');
    const allianceName = select?.value;
    
    if (!allianceName) {
        this.showNotification('Выберите альянс для добавления', 'warning');
        return;
    }
    
    if (group === 'A') {
        if (this.warGroupB.has(allianceName)) {
            this.showNotification('Этот альянс уже в Стороне Б', 'warning');
            return;
        }
        this.warGroupA.add(allianceName);
        this.showNotification(`Альянс "${allianceName}" добавлен в Сторону А`, 'success');
    } else {
        if (this.warGroupA.has(allianceName)) {
            this.showNotification('Этот альянс уже в Стороне А', 'warning');
            return;
        }
        this.warGroupB.add(allianceName);
        this.showNotification(`Альянс "${allianceName}" добавлен в Сторону Б`, 'success');
    }
    
    if (this.selectedAlliances.has(allianceName)) {
        this.selectedAlliances.delete(allianceName);
    }
    
    this.updateWarGroupsUI();
    this.updateAllianceSelectList();
    this.assignWarColors();
    this.applyFilters();
    this.saveState();
}

clearWarGroup(group) {
    if (group === 'A') {
        this.warGroupA.clear();
        this.showNotification('Сторона А очищена', 'info');
    } else {
        this.warGroupB.clear();
        this.showNotification('Сторона Б очищена', 'info');
    }
    
    this.updateWarGroupsUI();
    this.updateAllianceSelectList();
    this.assignWarColors();
    this.applyFilters();
    this.saveState();
}

removeAllianceFromWarGroup(allianceName, group) {
    if (group === 'A') {
        this.warGroupA.delete(allianceName);
    } else {
        this.warGroupB.delete(allianceName);
    }
    
    this.updateWarGroupsUI();
    this.updateAllianceSelectList();
    this.assignWarColors();
    this.applyFilters();
    this.saveState();
    this.showNotification(`Альянс "${allianceName}" удален из группы`, 'info');
}

updateWarGroupsUI() {
    const groupAList = document.getElementById('warGroupAList');
    const groupBList = document.getElementById('warGroupBList');
    const groupACount = document.getElementById('groupACount');
    const groupBCount = document.getElementById('groupBCount');
    
    if (groupAList) {
        if (this.warGroupA.size === 0) {
            groupAList.innerHTML = '<div style="color: #888; font-size: 11px; padding: 5px;">Нет альянсов</div>';
        } else {
            let html = '';
            this.warGroupA.forEach(alliance => {
                html += `<span class="war-alliance-tag remove-btn" onclick="window.mapRenderer.removeAllianceFromWarGroup('${this.escapeHtml(alliance).replace(/'/g, "\\'")}', 'A')">
                    ${this.escapeHtml(alliance)} ✕
                </span>`;
            });
            groupAList.innerHTML = html;
        }
        if (groupACount) groupACount.textContent = this.warGroupA.size;
    }
    
    if (groupBList) {
        if (this.warGroupB.size === 0) {
            groupBList.innerHTML = '<div style="color: #888; font-size: 11px; padding: 5px;">Нет альянсов</div>';
        } else {
            let html = '';
            this.warGroupB.forEach(alliance => {
                html += `<span class="war-alliance-tag remove-btn" onclick="window.mapRenderer.removeAllianceFromWarGroup('${this.escapeHtml(alliance).replace(/'/g, "\\'")}', 'B')">
                    ${this.escapeHtml(alliance)} ✕
                </span>`;
            });
            groupBList.innerHTML = html;
        }
        if (groupBCount) groupBCount.textContent = this.warGroupB.size;
    }
}


	
findNearestCastles() {
    const activeAlliances = this.getSelectedAlliancesForFilter();
    
    if (activeAlliances.size === 0) {
        this.showNotification('Выберите хотя бы один альянс или настройте группы в режиме войны', 'warning');
        if (document.getElementById('nearestCastlesMode')) {
            document.getElementById('nearestCastlesMode').checked = false;
        }
        this.showNearestCastlesMode = false;
        return;
    }
    
    const searchX = parseInt(prompt(`Введите координату X (0-${this.mapSize}):`, String(Math.round(this.mapSize / 2))));
    const searchY = parseInt(prompt(`Введите координату Y (0-${this.mapSize}):`, String(Math.round(this.mapSize / 2))));
    const radius = 30;
    
    if (isNaN(searchX) || isNaN(searchY)) {
        this.showNotification('Введите корректные координаты', 'warning');
        if (document.getElementById('nearestCastlesMode')) {
            document.getElementById('nearestCastlesMode').checked = false;
        }
        this.showNearestCastlesMode = false;
        return;
    }
    
    if (!this.isValidCoordinates(searchX, searchY)) {
        this.showNotification(`Координаты должны быть 0-${this.mapSize}`, 'warning');
        if (document.getElementById('nearestCastlesMode')) {
            document.getElementById('nearestCastlesMode').checked = false;
        }
        this.showNearestCastlesMode = false;
        return;
    }
    
    const castlesInRadius = this.objects.filter(obj => {
        if (obj.type !== 'player') return false;
        
        const distance = Math.sqrt(
            Math.pow(obj.x - searchX, 2) + Math.pow(obj.y - searchY, 2)
        );
        
        if (distance > radius) return false;
        
        const playerName = obj.playerName || obj.castleName || obj.name;
        const alliance = this.playerAlliances.get(playerName) || 'БЕЗ АЛЬЯНСА';
        
        return activeAlliances.has(alliance);
    }).map(castle => {
        const distance = Math.sqrt(
            Math.pow(castle.x - searchX, 2) + Math.pow(castle.y - searchY, 2)
        );
        const alliance = this.playerAlliances.get(castle.playerName || castle.castleName || castle.name) || 'БЕЗ АЛЬЯНСА';
        let side = '';
        if (this.warMode) {
            if (this.warGroupA.has(alliance)) side = ' [Сторона А]';
            else if (this.warGroupB.has(alliance)) side = ' [Сторона Б]';
        }
        return { ...castle, distance: Math.round(distance), side: side };
    }).sort((a, b) => a.distance - b.distance);
    
    if (castlesInRadius.length === 0) {
        this.showNotification('В радиусе 30 клеток нет замков выбранных альянсов', 'info');
        if (document.getElementById('nearestCastlesMode')) {
            document.getElementById('nearestCastlesMode').checked = false;
        }
        this.showNearestCastlesMode = false;
        return;
    }
    
    let resultHtml = `
        <h4>Ближайшие замки от [${searchX}, ${searchY}]</h4>
        <div style="max-height: 300px; overflow-y: auto; margin-top: 10px;">
    `;
    
    castlesInRadius.forEach((castle, index) => {
        const playerName = castle.playerName || castle.castleName || castle.name;
        const alliance = this.playerAlliances.get(playerName) || 'БЕЗ АЛЬЯНСА';
        
        resultHtml += `
            <div style="
                padding: 6px;
                margin-bottom: 4px;
                background: rgba(76, 175, 80, 0.1);
                border-left: 3px solid ${castle.side === ' [Сторона А]' ? '#ffffff' : '#4CAF50'};
                border-radius: 2px;
                font-size: 12px;
                cursor: pointer;
            " onclick='window.mapRenderer.showModalForObject(${JSON.stringify(castle).replace(/'/g, "\\'")})'>
                <strong>${index + 1}. ${this.escapeHtml(playerName)}${castle.side || ''}</strong>
                <div style="font-size: 11px; color: #ccc;">
                    Альянс: ${this.escapeHtml(alliance)} | Рейтинг: ${castle.rating || 'N/A'}
                </div>
                <div style="font-size: 11px; color: #4CAF50;">
                    [${castle.x}, ${castle.y}] - ${castle.distance} клеток
                </div>
            </div>
        `;
    });
    
    resultHtml += `</div>`;
    
    const modal = document.getElementById('objectModal');
    const title = document.getElementById('modalTitle');
    const info = document.getElementById('modalInfo');
    const modalButtons = document.querySelector('.modal-buttons');
    
    if (modal && title && info && modalButtons) {
        title.textContent = 'Ближайшие замки';
        info.innerHTML = resultHtml;
        modalButtons.style.display = 'none';
        modal.classList.add('active');
        
        const closeBtn = document.createElement('button');
        closeBtn.textContent = 'Закрыть';
        closeBtn.className = 'close';
        closeBtn.style.marginTop = '15px';
        closeBtn.onclick = () => {
            modal.classList.remove('active');
            modalButtons.style.display = 'flex';
        };
        info.appendChild(closeBtn);
    }
    
    this.showNotification(`Найдено ${castlesInRadius.length} замков в радиусе 30 клеток`, 'success');
}

showModalForObject(obj) {
    this.showModal(obj);
}

    
    showNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: ${type === 'success' ? '#4CAF50' : type === 'error' ? '#f44336' : '#2196F3'};
            color: white;
            padding: 12px 20px;
            border-radius: 5px;
            z-index: 10001;
            font-size: 14px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.3);
        `;
        notification.textContent = message;
        
        document.body.appendChild(notification);
        
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 3000);
    }
    
    loadSettings() {
        try {
            const settings = JSON.parse(localStorage.getItem('mapSettings') || '{}');
            
            this.autoSave = settings.autoSave !== undefined ? settings.autoSave : true;
            this.showLabels = settings.showLabels !== undefined ? settings.showLabels : true;
            this.objectSize = settings.objectSize || 16;
            this.imagesPath = settings.imagesPath || 'images/';
            
        } catch (error) {
            console.error('Ошибка загрузки настроек:', error);
        }
    }
    
    saveSettings() {
        const settings = {
            autoSave: this.autoSave,
            showLabels: this.showLabels,
            objectSize: this.objectSize,
            imagesPath: this.imagesPath
        };
        
        localStorage.setItem('mapSettings', JSON.stringify(settings));
    }
    
async datasetStore(mode, operation) {
    if (!this.database) {
        this.database = new Promise((resolve, reject) => {
            const request = indexedDB.open('tlwk-map', 1);
            request.onupgradeneeded = () => request.result.createObjectStore('datasets');
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }
    const db = await this.database;
    return new Promise((resolve, reject) => {
        const tx = db.transaction('datasets', mode);
        const request = operation(tx.objectStore('datasets'));
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error);
    });
}

async loadState() {
    try {
        const state = JSON.parse(localStorage.getItem('mapState') || '{}');
        if (state.view) {
            const view = state.view;
            this.zoom = view.zoom || 1;
            this.offsetX = view.offsetX || 0;
            this.offsetY = (view.offsetY || 0) - (this.mapSize - (state.mapSize || 300)) * this.cellSize * this.zoom;
        }
        const groups = state.alliancesState || {};
        for (const key of ['selectedAlliances', 'warGroupA', 'warGroupB']) {
            this[key] = new Set(groups[key] || []);
        }
        this.objects = state.objects || [];
        const saved = await this.datasetStore('readonly', store => store.get('objects'));
        if (saved) this.objects = saved;
        if (!saved && this.objects.length) await this.saveObjects();
    } catch (error) {
        console.warn('Ошибка восстановления карты:', error);
    }
    this.totalObjects = this.objects.length;
    for (const obj of this.objects) {
        const player = obj.playerName || obj.castleName;
        if (player && obj.alliance && obj.alliance !== 'Не найден') this.playerAlliances.set(player, obj.alliance);
        if (obj.playerName && obj.rating) this.playerRatings.set(obj.playerName, obj.rating);
    }
    this.applyFilters();
    this.updateStats();
}

async saveObjects() {
    try {
        await this.datasetStore('readwrite', store => store.put(this.objects, 'objects'));
    } catch (error) {
        console.warn(error);
        this.showNotification('Не удалось сохранить объекты в браузере', 'warning');
    }
}

saveState() {
    if (!this.ready) return;
    try {
        localStorage.setItem('mapState', JSON.stringify({
            mapSize: this.mapSize,
            view: { offsetX: this.offsetX, offsetY: this.offsetY, zoom: this.zoom },
            alliancesState: {
                selectedAlliances: [...this.selectedAlliances],
                warGroupA: [...this.warGroupA],
                warGroupB: [...this.warGroupB]
            }
        }));
    } catch (error) {
        console.warn('Не удалось сохранить положение карты:', error);
    }
}

clearState() {
    localStorage.removeItem('mapState');
    this.objects = [];
    this.saveObjects();
    this.filteredObjects = [];
    this.selectedObject = null;
    this.clearHighlights();
    this.selectedAlliances.clear();
    this.filteredPlayers.clear();
    this.alliances.clear();
    this.playerAlliances.clear();
    this.playerRatings.clear();
    this.highlightedDomains.clear();
    this.warGroupA.clear();
    this.warGroupB.clear();
    this.centerMap();
    this.updateStats();
    this.updateAlliancesList();
    this.updateDomainsList();
    this.updateWarGroupsUI();
}

    
async loadFromFile() {
    try {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.txt,.text/plain';
        
        input.onchange = async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            
            // Проверка размера файла для мобильных
            if (file.size > 50 * 1024 * 1024) { // 50MB лимит
                this.showNotification('Файл слишком большой для телефона (макс. 50MB)', 'error');
                return;
            }
            
            const reader = new FileReader();
            reader.onload = async (event) => {
                try {
                    await this.parseData(event.target.result);
                } catch (err) {
                    console.error('Ошибка парсинга:', err);
                    this.hideLoading();
                    this.showNotification('Ошибка парсинга файла: ' + err.message, 'error');
                }
            };
            reader.onerror = (err) => {
                this.hideLoading();
                this.showNotification('Ошибка чтения файла', 'error');
            };
            reader.readAsText(file, 'UTF-8');
        };
        
        input.click();
    } catch (error) {
        console.error('Ошибка загрузки файла:', error);
        this.showNotification('Ошибка загрузки файла: ' + error.message, 'error');
    }
}
    
showLoading(message = 'Загрузка...') {
    const overlay = document.getElementById('loadingOverlay');
    const loadingText = document.getElementById('loadingText');
    const loadingBar = document.getElementById('loadingBar');
    
    if (overlay) {
        overlay.style.display = 'flex';
        const messageDiv = overlay.children[0];
        if (messageDiv) messageDiv.textContent = message;
    }
    
    if (loadingText) loadingText.textContent = '0%';
    if (loadingBar) loadingBar.style.width = '0%';
    
    setTimeout(() => {}, 0);
}
    
updateLoading(percent) {
    const loadingText = document.getElementById('loadingText');
    const loadingBar = document.getElementById('loadingBar');
    
    if (loadingText) loadingText.textContent = Math.round(percent) + '%';
    if (loadingBar) loadingBar.style.width = percent + '%';
    if (loadingBar && loadingBar.offsetHeight) {
        void loadingBar.offsetHeight;
    }
}
    
    hideLoading() {
        const overlay = document.getElementById('loadingOverlay');
        if (overlay) {
            setTimeout(() => {
                overlay.style.display = 'none';
            }, 500);
        }
    }
    
async parseData(text) {
    this.showLoading('Парсинг данных...');
    this.clearHighlights();
    
    this.objects = [];
    let currentDomain = null;
    
    const lines = text.split('\n');
    const totalLines = lines.length;
    
    console.log(`Начинаем парсинг ${totalLines} строк...`);
    
    const CHUNK_SIZE = 500;
    
    for (let i = 0; i < lines.length; i += CHUNK_SIZE) {
        const chunk = lines.slice(i, Math.min(i + CHUNK_SIZE, lines.length));
        
        for (let j = 0; j < chunk.length; j++) {
            const lineIndex = i + j;
            const line = chunk[j].trim();
            
            if (!line) continue;
            
            if (line.includes('Замок:')) {
                try {
                    const castleMatch = line.match(/(\d+)\.\s+Замок:\s+(.+)/);
                    if (castleMatch) {
                        const castle = {
                            type: 'player',
                            id: 'player',
                            number: parseInt(castleMatch[1]),
                            castleName: castleMatch[2].trim(),
                            playerName: '',
                            x: NaN,
                            y: NaN,
                            rating: 0,
                            alliance: '',
                            race: 'Люди',
                            foundAt: new Date().toLocaleString('ru-RU')
                        };
                        
                        for (let k = 1; k <= 6; k++) {
                            const nextLineIndex = lineIndex + k;
                            if (nextLineIndex >= totalLines) break;
                            
                            const infoLine = lines[nextLineIndex]?.trim();
                            if (!infoLine) continue;
                            if (/^\d+\./.test(infoLine)) break;
                            
                            if (infoLine.startsWith('Игрок:')) {
                                castle.playerName = infoLine.replace('Игрок:', '').trim();
                            } else if (infoLine.startsWith('Координаты:')) {
                                const coordsMatch = infoLine.match(/X:\s*(\d+)[,\s]+Y:\s*(\d+)/);
                                if (coordsMatch) {
                                    castle.x = parseInt(coordsMatch[1]);
                                    castle.y = parseInt(coordsMatch[2]);
                                }
                            } else if (infoLine.startsWith('Рейтинг:')) {
                                const ratingMatch = infoLine.match(/\d+/);
                                if (ratingMatch) {
                                    castle.rating = parseInt(ratingMatch[0]);
                                }
                            } else if (infoLine.startsWith('Альянс:')) {
                                castle.alliance = infoLine.replace('Альянс:', '').trim();
                                if (castle.alliance && castle.alliance !== 'Не найден') {
                                    const playerKey = castle.playerName || castle.castleName;
                                    if (playerKey) {
                                        this.playerAlliances.set(playerKey, castle.alliance);
                                    }
                                }
                            } else if (infoLine.startsWith('Раса:')) {
                                castle.race = infoLine.replace('Раса:', '').trim();
                            }
                        }
                        
                        if (this.isValidCoordinates(castle.x, castle.y)) {
                            castle.name = castle.castleName || castle.playerName || `Замок ${castle.number}`;
                            this.objects.push(castle);
                        }
                    }
                } catch (error) {
                    console.error('Ошибка парсинга замка:', error);
                }
                continue;
            }
            if (line.endsWith(':')) {
                const domainName = line.replace(':', '').trim();
                currentDomain = domainName;
                continue;
            }

            const domainCoordsMatch = line.match(/\d+\.\s+Координаты:\s+X:\s*(\d+)[,\s]+Y:\s*(\d+)/);
            if (domainCoordsMatch && currentDomain) {
                const x = parseInt(domainCoordsMatch[1]);
                const y = parseInt(domainCoordsMatch[2]);
                
                if (this.isValidCoordinates(x, y)) {
                    let objectType = this.detectDomainType(currentDomain);
                    
                    const domainObj = {
                        type: 'domain',
                        name: currentDomain,
                        x: x,
                        y: y,
                        domainType: objectType.id,
                        foundAt: new Date().toLocaleString('ru-RU')
                    };
                    
                    this.objects.push(domainObj);
                }
            }
        }
        
        const progress = Math.min(100, Math.round(((i + CHUNK_SIZE) / totalLines) * 100));
        this.updateLoading(progress);
        await this.sleep(1);
    }
    
    this.totalObjects = this.objects.length;
    console.log(`Загружено: ${this.objects.length} объектов`);
    
    this.showLoading('Анализ альянсов...');
    await this.sleep(10);
    this.applyFilters();
    this.updateStats();
    this.analyzeAlliances();
    this.updateAlliancesList();
    this.updateDomainsList();
    this.updateWarGroupsUI?.();
    this.updateAllianceSelectList?.();
    
    if (this.autoSave) {
        await this.saveObjects();
        this.saveState();
    }
    
    this.hideLoading();
    
    if (this.objects.length > 0) {
        setTimeout(() => this.centerOnObjects(), 100);
    }
    
    this.showNotification(`Загружено ${this.objects.length} объектов`, 'success');
}

sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
    
detectDomainType(domainName) {
    const domainNameLower = domainName.toLowerCase();
    const domainTypes = {
        '485': { id: '485', name: 'Пещера ужаса' },
        '442': { id: '442', name: 'Поле брани' },
        '443': { id: '443', name: 'Гиблая долина' },
        '441': { id: '441', name: 'Храм проклятых' },
        '447': { id: '447', name: 'Древние руины' },
        '446': { id: '446', name: 'Анархисты' },
        '445': { id: '445', name: 'Лагерь археологов' },
        '444': { id: '444', name: 'Заброшенный замок' },
        '448': { id: '448', name: 'Источник энергии' },
        '1': { id: '1', name: 'Железный оазис' },
        '2': { id: '2', name: 'Древесный оазис' },
        '3': { id: '3', name: 'Каменный оазис' },
        '4': { id: '4', name: 'Пищевой оазис' },
        '5': { id: '5', name: 'Смешанный оазис' }
    };
    
    const mapping = {
        'пещера ужаса': '485',
        'поле брани': '442',
        'гиблая долина': '443',
        'храм проклятых': '441',
        'древние руины': '447',
        'анархисты': '446',
        'лагерь археологов': '445',
        'заброшенный замок': '444',
        'источник энергии': '448',
        'железный оазис': '1',
        'древесный оазис': '2',
        'каменный оазис': '3',
        'пищевой оазис': '4',
        'смешанный оазис': '5'
    };
    
    for (const [key, typeId] of Object.entries(mapping)) {
        if (domainNameLower.includes(key)) {
            return domainTypes[typeId] || { id: 'domain', name: domainName };
        }
    }
    
    return { id: 'domain', name: domainName };
}   
    isValidCoordinates(x, y) {
        return !isNaN(x) && !isNaN(y) && 
               x >= 0 && x <= this.mapSize && 
               y >= 0 && y <= this.mapSize;
    }
    
applyFilters() {
    this.filteredObjects = this.objects;
    this.filteredPlayers.clear();
    
    if (this.currentFilter !== 'all') {
        this.filteredObjects = this.filteredObjects.filter(obj => {
            if (this.currentFilter === '444') {
                if (obj.type === 'player') {
                    const playerName = obj.playerName || obj.castleName || obj.name || '';
                    return playerName.toLowerCase().includes('заброшенный замок');
                } else if (obj.type === 'domain') {
                    return obj.domainType === '444';
                }
                return false;
            } else if (this.currentFilter === 'player') {
                return obj.type === 'player';
            } else if (this.currentFilter === 'domain') {
                return obj.type === 'domain';
            } else {
                return obj.domainType === this.currentFilter || obj.id === this.currentFilter;
            }
        });
    }
    
    if (this.playerFilter) {
        this.filteredObjects = this.filteredObjects.filter(obj =>
            obj.type === 'player' && obj.playerName?.toLowerCase().includes(this.playerFilter)
        );
    }
    
    if (this.showNearestCastlesMode) {
        const activeAlliances = this.getSelectedAlliancesForFilter();
        if (activeAlliances.size > 0) {
            this.filteredObjects = this.filteredObjects.filter(obj => {
                if (obj.type !== 'player') return false;
                const playerName = obj.playerName || obj.castleName || obj.name;
                const alliance = this.playerAlliances.get(playerName) || 'БЕЗ АЛЬЯНСА';
                return activeAlliances.has(alliance);
            });
        }
    }
    
    if (this.allianceFilter) {
        this.filteredObjects = this.filteredObjects.filter(obj => 
            obj.alliance && obj.alliance.toLowerCase().includes(this.allianceFilter)
        );
    }
    
    if (this.ratingFilter > 0) {
        this.filteredObjects = this.filteredObjects.filter(obj => 
            obj.rating && obj.rating >= this.ratingFilter
        );
    }
    
    const activeAlliances = this.getSelectedAlliancesForFilter();
    if (this.currentTab === 'alliances' && activeAlliances.size > 0) {
        this.filteredObjects = this.filteredObjects.filter(obj => {
            if (obj.type === 'player') {
                const alliance = this.playerAlliances.get(obj.playerName || obj.castleName || obj.name) || 'БЕЗ АЛЬЯНСА';
                return activeAlliances.has(alliance);
            }
            return true;
        });
    }
    
    if (this.currentTab === 'domains') {
        const domainType = document.getElementById('domainType').value;
        if (domainType !== 'all') {
            this.filteredObjects = this.filteredObjects.filter(obj => {
                if (obj.type === 'domain') {
                    return obj.domainType === domainType;
                } else if (obj.type === 'player' && domainType === '444') {
                    const playerName = obj.playerName || obj.castleName || obj.name || '';
                    return playerName.toLowerCase().includes('заброшенный замок');
                }
                return false;
            });
        } else {
            this.filteredObjects = this.filteredObjects.filter(obj => {
                if (obj.type === 'domain') return true;
                if (obj.type === 'player') {
                    const playerName = obj.playerName || obj.castleName || obj.name || '';
                    return playerName.toLowerCase().includes('заброшенный замок');
                }
                return false;
            });
        }
    }
    
    if (Number.isFinite(this.maxObjects)) this.filteredObjects = this.filteredObjects.slice(0, this.maxObjects);
    console.log(`После фильтрации: ${this.filteredObjects.length} объектов`);
    this.updateStats();
}
    updateStats() {
        const total = this.objects.length;
        const filtered = this.filteredObjects.length;
        
        const objectsCount = document.getElementById('objectsCount');
        const filteredCount = document.getElementById('filteredCount');
        
        if (objectsCount) objectsCount.textContent = total;
        if (filteredCount) filteredCount.textContent = filtered;
    }
    initAlliances() {
        this.analyzeAlliances();
        this.updateAlliancesList();
    }
    
    analyzeAlliances() {
        console.log('Анализ альянсов...');
        
        this.alliances.clear();
        const castles = this.objects.filter(obj => obj.type === 'player');
        
        console.log(`Анализируем ${castles.length} замков для альянсов`);
        
        castles.forEach(castle => {
            if (castle.playerName || castle.castleName || castle.name) {
                const playerName = castle.playerName || castle.castleName || castle.name;
                const alliance = castle.alliance || this.playerAlliances.get(playerName) || 'БЕЗ АЛЬЯНСА';
                const allianceName = alliance.trim();
                
                if (allianceName && allianceName !== 'Не найден' && allianceName !== 'Ошибка получения') {
                    if (!this.alliances.has(allianceName)) {
                        this.alliances.set(allianceName, {
                            name: allianceName,
                            castles: [],
                            players: new Set(),
                            totalRating: 0,
                            avgRating: 0,
                            castleCount: 0,
                            playerCount: 0
                        });
                    }
                    
                    const allianceData = this.alliances.get(allianceName);
                    allianceData.castles.push(castle);
                    allianceData.players.add(playerName);
                    allianceData.castleCount = allianceData.castles.length;
                    allianceData.playerCount = allianceData.players.size;
                    
                    if (castle.rating) {
                        allianceData.totalRating += castle.rating;
                        allianceData.avgRating = Math.round(allianceData.totalRating / allianceData.castleCount);
                    }
                }
            }
        });
        
        this.alliances = new Map([...this.alliances.entries()].sort((a, b) => 
            b[1].castleCount - a[1].castleCount
        ));
        
        console.log(`Найдено ${this.alliances.size} альянсов`);
    }
    
updateAlliancesList() {
    const list = document.getElementById('alliancesList');
    if (!list) return;
    
    let html = '';
    let totalCastles = 0;
    
    const totalSpan = document.getElementById('totalAlliancesCount');
    if (totalSpan) totalSpan.textContent = this.alliances.size;
    
    if (this.alliances.size === 0) {
        list.innerHTML = '<div style="text-align:center;padding:20px;color:#888;">Нет альянсов</div>';
        document.getElementById('totalPlayersCount').textContent = '0';
        this.updateSelectedCount();
        return;
    }
    
    this.alliances.forEach((alliance, name) => {
        totalCastles += alliance.castleCount;
        
        let checked = false;
        let groupInfo = '';
        
        if (this.warMode) {
            if (this.warGroupA.has(name)) {
                checked = true;
                groupInfo = '<span style="color: #ffffff; font-size: 10px; margin-left: 5px;">[Сторона А]</span>';
            } else if (this.warGroupB.has(name)) {
                checked = true;
                groupInfo = '<span style="color: #ff4444; font-size: 10px; margin-left: 5px;">[Сторона Б]</span>';
            }
        } else {
            checked = this.selectedAlliances.has(name);
        }
        
        const escapedName = name.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
        
        let borderColor = '';
        if (this.warMode) {
            if (this.warGroupA.has(name)) borderColor = 'style="border-left-color: #ffffff;"';
            else if (this.warGroupB.has(name)) borderColor = 'style="border-left-color: #ff4444;"';
        }
        
        html += `
            <div class="alliance-item" data-alliance-name="${escapedName}" ${borderColor}>
                <input type="checkbox" id="alliance_${this.escapeId(name)}" ${checked ? 'checked' : ''}>
                <label for="alliance_${this.escapeId(name)}">
                    <div class="alliance-name">
                        <strong>${this.escapeHtml(name)}</strong> ${groupInfo}
                    </div>
                    <div class="alliance-stats">
                         ${alliance.castleCount} замков |  ${alliance.playerCount} игроков
                    </div>
                </label>
            </div>
        `;
    });
    
    list.innerHTML = html;
    
    document.querySelectorAll('#alliancesList .alliance-item').forEach(item => {
        const allianceName = item.getAttribute('data-alliance-name');
        const checkbox = item.querySelector('input[type="checkbox"]');
        
        if (!checkbox || !allianceName) return;
        
        checkbox.addEventListener('change', (e) => {
            e.stopPropagation();
            
            if (this.warMode) {
                this.showNotification('В режиме войны используйте панель "Сторона А" и "Сторона Б" для управления', 'info');
                checkbox.checked = !checkbox.checked;
                return;
            }
            
            if (checkbox.checked) {
                this.selectedAlliances.add(allianceName);
            } else {
                this.selectedAlliances.delete(allianceName);
            }
            this.updateSelectedCount();
            this.applyFilters();
            this.saveState();
        });
        
        item.addEventListener('click', (e) => {
            if (e.target !== checkbox && e.target.tagName !== 'INPUT' && e.target.tagName !== 'LABEL') {
                if (this.warMode) {
                    this.showNotification('В режиме войны используйте панель "Сторона А" и "Сторона Б" для управления', 'info');
                    return;
                }
                checkbox.checked = !checkbox.checked;
                if (checkbox.checked) {
                    this.selectedAlliances.add(allianceName);
                } else {
                    this.selectedAlliances.delete(allianceName);
                }
                this.updateSelectedCount();
                this.applyFilters();
                this.saveState();
            }
        });
    });
    
    document.getElementById('totalPlayersCount').textContent = totalCastles;
    this.updateSelectedCount();
    
    const allianceFilter = document.getElementById('allianceFilter');
    const playerFilter = document.getElementById('playerFilter');
    if (allianceFilter && allianceFilter.value) {
        this.filterAlliances(allianceFilter.value);
    }
    if (playerFilter && playerFilter.value) {
        this.filterAlliancesByPlayer(playerFilter.value);
    }
}

escapeHtml(str) {
    if (!str) return '';
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

updateSelectedCount() {
    const count = this.selectedAlliances.size;
    const total = this.alliances.size;
    document.getElementById('selectedAlliancesCount').textContent = count;
}

filterAlliances(searchText) {
    const searchLower = searchText.toLowerCase();
    const items = document.querySelectorAll('#alliancesList .alliance-item');
    
    items.forEach(item => {
        const name = item.getAttribute('data-alliance-name');
        if (name && name.toLowerCase().includes(searchLower)) {
            item.style.display = 'flex';
        } else {
            item.style.display = 'none';
        }
    });
}

filterAlliancesByPlayer(searchText) {
    const searchLower = searchText.toLowerCase();
    const items = document.querySelectorAll('#alliancesList .alliance-item');
    
    items.forEach(item => {
        const allianceName = item.getAttribute('data-alliance-name');
        if (!allianceName) return;
        
        const alliance = this.alliances.get(allianceName);
        if (alliance) {
            const found = Array.from(alliance.players).some(player => 
                player.toLowerCase().includes(searchLower)
            );
            item.style.display = (!searchText || found) ? 'flex' : 'none';
        } else {
            item.style.display = 'flex';
        }
    });
}

filterAlliancesByPlayer(searchText) {
    const searchLower = searchText.toLowerCase();
    document.querySelectorAll('.alliance-item').forEach(item => {
        const allianceName = item.getAttribute('data-alliance-name');
        if (!allianceName) return;
        const alliance = this.alliances.get(allianceName);
        if (alliance) {
            const hasPlayer = Array.from(alliance.players).some(player => 
                player.toLowerCase().includes(searchLower)
            );
            item.style.display = !searchText || hasPlayer ? 'flex' : 'none';
        }
    });
}


    setupAllianceItemListeners() {
        const allianceItems = document.querySelectorAll('.alliance-item[data-alliance]');
        
        allianceItems.forEach(item => {
            const allianceName = item.getAttribute('data-alliance');
            const checkbox = item.querySelector('input[type="checkbox"]');
            
            if (!checkbox) return;
            
            checkbox.addEventListener('change', () => {
                if (this.warMode && this.selectedAlliances.size >= 2 && !this.selectedAlliances.has(allianceName)) {
                    alert('В режиме войны можно выбрать только 2 альянса');
                    checkbox.checked = false;
                    return;
                }
                this.toggleAlliance(allianceName);
            });
            
            item.addEventListener('click', (e) => {
                if (e.target !== checkbox) {
                    if (this.warMode && this.selectedAlliances.size >= 2 && !this.selectedAlliances.has(allianceName)) {
                        alert('В режиме войны можно выбрать только 2 альянса');
                        return;
                    }
                    checkbox.checked = !checkbox.checked;
                    this.toggleAlliance(allianceName);
                }
            });
        });
    }
    
    toggleAlliance(allianceName) {
        if (this.selectedAlliances.has(allianceName)) {
            this.selectedAlliances.delete(allianceName);
        } else {
            this.selectedAlliances.add(allianceName);
        }
        this.updateSelectedCount();
        this.applyFilters();
        this.saveState();
        
        if (this.warMode) {
            this.assignWarColors();
        }
    }
    
selectAllAlliances() {
    if (this.warMode) {
        this.showNotification('В режиме войны используйте панель "Сторона А" и "Сторона Б" для выбора альянсов', 'warning');
        return;
    }
    this.alliances.forEach((alliance, name) => {
        this.selectedAlliances.add(name);
    });
    this.updateAlliancesList();
    this.applyFilters();
    this.saveState();
}
    
deselectAllAlliances() {
    if (this.warMode) {
        this.clearWarGroup('A');
        this.clearWarGroup('B');
    } else {
        this.selectedAlliances.clear();
    }
    this.updateAlliancesList();
    this.applyFilters();
    this.allianceColors.clear();
    this.saveState();
}
    
    filterAlliances(searchText) {
        const list = document.getElementById('alliancesList');
        if (!list) return;
        
        const searchLower = searchText.toLowerCase();
        const allianceItems = list.querySelectorAll('.alliance-item[data-alliance]');
        
        allianceItems.forEach(item => {
            const allianceName = item.getAttribute('data-alliance');
            const shouldShow = !searchText || allianceName.toLowerCase().includes(searchLower);
            
            item.style.display = shouldShow ? 'block' : 'none';
        });
        
        const allItem = list.querySelector('.alliance-item:first-child');
        if (allItem) {
            allItem.style.display = searchText ? 'none' : 'block';
        }
    }
    
updateSelectedCount() {
    let count;
    if (this.warMode) {
        count = this.warGroupA.size + this.warGroupB.size;
    } else {
        count = this.selectedAlliances.size;
    }
    const total = this.alliances.size;
    const countSpan = document.getElementById('selectedAlliancesCount');
    if (countSpan) countSpan.textContent = count;
}
    
assignWarColors() {
    this.allianceColors.clear();
    if (this.warMode) {
        this.warGroupA.forEach(alliance => {
            this.allianceColors.set(alliance, '#ffffff');
        });
        this.warGroupB.forEach(alliance => {
            this.allianceColors.set(alliance, '#ff4444');
        });
    }
    this.updateAlliancesList();
}
    
	getSelectedAlliancesForFilter() {
    if (this.warMode && (this.warGroupA.size > 0 || this.warGroupB.size > 0)) {
        const combined = new Set();
        this.warGroupA.forEach(a => combined.add(a));
        this.warGroupB.forEach(a => combined.add(a));
        return combined;
    }
    return this.selectedAlliances;
}
    
    initDomains() {
        this.updateDomainsList();
    }
    
updateDomainsList() {
    const list = document.getElementById('domainsList');
    if (!list) return;
    
    const domainType = document.getElementById('domainType').value;
    const currentDomainTypeSpan = document.getElementById('currentDomainType');
    const domainsCountSpan = document.getElementById('domainsCount');
    
    const domainObjects = this.objects.filter(obj => {
        if (obj.type === 'domain') {
            return domainType === 'all' ? true : obj.domainType === domainType;
        }
        if (obj.type === 'player') {
            const playerName = obj.playerName || obj.castleName || obj.name || '';
            const isAbandoned = playerName.toLowerCase().includes('заброшенный замок');
            if (domainType === 'all') return isAbandoned;
            if (domainType === '444') return isAbandoned;
        }
        return false;
    }).sort((a, b) => {
        if (a.x !== b.x) return a.x - b.x;
        return a.y - b.y;
    });
    
    let html = '';
    
    if (domainObjects.length === 0) {
        html = '<div style="text-align:center;padding:20px;color:#888;">Владения не найдены</div>';
    } else {
        domainObjects.forEach((domain, index) => {
            let domainName;
            if (domain.type === 'player') {
                domainName = 'Заброшенный замок';
            } else {
                domainName = this.typeNames[domain.domainType] || domain.name;
            }
            
            const isHighlighted = this.highlightedDomains.has(`${domain.x},${domain.y}`);
            const highlightClass = isHighlighted ? 'highlighted' : '';
            
            html += `
                <div class="domain-item ${highlightClass}" data-x="${domain.x}" data-y="${domain.y}">
                    <div class="domain-info">
                        <div class="domain-name">${this.escapeHtml(domainName)}</div>
                        <div class="domain-coords">[${domain.x}, ${domain.y}]</div>
                    </div>
                    <div class="domain-buttons">
                        <button class="copy-btn" onclick="window.mapRenderer.copySingleCoordinate(${domain.x}, ${domain.y})">Копировать</button>
                        <button class="go-btn" onclick="window.mapRenderer.goToDomain(${domain.x}, ${domain.y})">Перейти</button>
                    </div>
                </div>
            `;
        });
    }
    
    list.innerHTML = html;
    
    if (domainsCountSpan) domainsCountSpan.textContent = domainObjects.length;
    if (currentDomainTypeSpan) {
        const typeNames = {
            'all': 'Все владения',
            '444': 'Заброшенный замок',
            '485': 'Пещера ужаса',
            '442': 'Поле брани',
            '443': 'Гиблая долина',
            '441': 'Храм проклятых',
            '447': 'Древние руины',
            '446': 'Анархисты',
            '445': 'Лагерь археологов',
            '448': 'Источник энергии',
            '1': 'Железный оазис',
            '2': 'Древесный оазис',
            '3': 'Каменный оазис',
            '4': 'Пищевой оазис',
            '5': 'Смешанный оазис'
        };
        currentDomainTypeSpan.textContent = typeNames[domainType] || domainType;
    }
} 
copyAllDomainsCoordinates() {
    const domainType = document.getElementById('domainType').value;
    const domainObjects = this.objects.filter(obj => {
        if (obj.type === 'domain') {
            return domainType === 'all' ? true : obj.domainType === domainType;
        }

        if (obj.type === 'player') {
            const playerName = obj.playerName || obj.castleName || obj.name || '';
            const isAbandoned = playerName.toLowerCase().includes('заброшенный замок');
            
            if (domainType === 'all') {
                return isAbandoned;
            } else if (domainType === '444') {
                return isAbandoned;
            }
        }
        return false;
    });
    
    if (domainObjects.length === 0) {
        this.showNotification('Нет владений для копирования', 'warning');
        return;
    }
    
    const text = domainObjects.map(obj => {
        let name;
        if (obj.type === 'player') {
            name = 'Заброшенный замок';
 
            const rating = obj.rating ? ` (Рейтинг: ${obj.rating})` : '';
            return `${name}${rating}: [${obj.x}, ${obj.y}]`;
        } else {
            name = this.typeNames[obj.domainType] || obj.name;
            return `${name}: [${obj.x}, ${obj.y}]`;
        }
    }).join('\n');
    
    navigator.clipboard.writeText(text).then(() => {
        this.showNotification(`Скопировано ${domainObjects.length} координат`, 'success');
    }).catch(err => {
        this.showNotification('Ошибка копирования', 'error');
    });
}
    copySingleCoordinate(x, y) {
        const text = `[${x}, ${y}]`;
        
        navigator.clipboard.writeText(text).then(() => {
            this.showNotification(`Координаты [${x}, ${y}] скопированы!`, 'success');
        }).catch(err => {
            this.showNotification('Ошибка копирования', 'error');
        });
    }
    
    goToDomain(x, y) {
        this.showNotification(`Переход к [${x}, ${y}]...`, 'info');
        this.scrollToCoordinates(x, y);
    }
    
findNearestDomains() {
    const searchX = parseInt(document.getElementById('searchX').value);
    const searchY = parseInt(document.getElementById('searchY').value);
    const domainCount = parseInt(document.getElementById('domainCount').value);
    const domainType = document.getElementById('domainType').value;
    
    if (isNaN(searchX) || isNaN(searchY)) {
        this.showNotification('Введите корректные координаты', 'warning');
        return;
    }
    
    if (!this.isValidCoordinates(searchX, searchY)) {
        this.showNotification(`Координаты должны быть 0-${this.mapSize}`, 'warning');
        return;
    }
    
    let filteredDomains = this.objects.filter(obj => {
        if (obj.type === 'domain') {
            return domainType === 'all' ? true : obj.domainType === domainType;
        }
        if (obj.type === 'player') {
            const playerName = obj.playerName || obj.castleName || obj.name || '';
            const isAbandoned = playerName.toLowerCase().includes('заброшенный замок');
            
            if (domainType === 'all') {
                return isAbandoned;
            } else if (domainType === '444') {
                return isAbandoned;
            }
        }
        return false;
    });
    
    if (filteredDomains.length === 0) {
        this.showNotification('Владения не найдены', 'warning');
        return;
    }
    
    const domainsWithDistance = filteredDomains.map(domain => {
        const distance = Math.sqrt(
            Math.pow(domain.x - searchX, 2) + Math.pow(domain.y - searchY, 2)
        );
        return { ...domain, distance: Math.round(distance) };
    });
    
    domainsWithDistance.sort((a, b) => a.distance - b.distance);
    
    const nearestDomains = domainsWithDistance.slice(0, Math.min(domainCount, domainsWithDistance.length));
    
    this.highlightedDomains.clear();
    nearestDomains.forEach(domain => {
        this.highlightedDomains.add(`${domain.x},${domain.y}`);
    });
    
    this.showNearestDomainsList(nearestDomains, searchX, searchY);
    this.showNotification(`Найдено ${nearestDomains.length} ближайших владений`, 'success');
    this.applyFilters();
}   
showNearestDomainsList(domains, centerX, centerY) {
    const domainsList = document.getElementById('domainsList');
    
    let html = `
        <div style="margin-bottom: 8px; padding: 6px; background: rgba(76, 175, 80, 0.1); border-radius: 3px; font-size: 9px;">
            <div style="color: #4CAF50; font-weight: bold;">
                Ближайшие от [${centerX}, ${centerY}]
            </div>
        </div>
    `;
    
    if (domains.length > 0) {
        domains.forEach((domain, index) => {
            let domainName;
            if (domain.type === 'player') {
                domainName = 'Заброшенный замок';
            } else {
                domainName = this.typeNames[domain.domainType] || domain.name;
            }
            
            html += `
                <div class="domain-item highlighted">
                    <div>
                        <span style="color: #ffcc00; font-weight: bold; font-size: 8px;">${index + 1}.</span>
                        <span class="domain-type">${domainName}</span>
                        <span class="domain-coords">[${domain.x}, ${domain.y}]</span>
                        <span style="color: #ccc; font-size: 8px;">
                             ${domain.distance} клеток
                        </span>
                    </div>
                    <div class="domain-buttons">
                        <button class="copy-btn" onclick="window.mapRenderer.copySingleCoordinate(${domain.x}, ${domain.y})">Копировать</button>
                        <button class="go-btn" onclick="window.mapRenderer.goToDomain(${domain.x}, ${domain.y})">Перейти</button>
                    </div>
                </div>
            `;
        });
        
        html += `
            <div style="margin-top: 8px; padding: 6px; background: rgba(255, 152, 0, 0.1); border-radius: 3px; font-size: 10px;">
                <div style="color: #ff9800;">Сводка:</div>
                <div>Всего: ${domains.length}</div>
                <div>Ближайшее: ${domains[0].distance} клеток</div>
                <div>Дальнее: ${domains[domains.length-1].distance} клеток</div>
            </div>
        `;
    }
    
    domainsList.innerHTML = html;
}  
switchTab(tab) {
    this.currentTab = tab;
    
    document.querySelectorAll('.tab-button').forEach(button => {
        button.classList.toggle('active', button.getAttribute('data-tab') === tab);
    });
    
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.toggle('active', content.id === `tab${tab.charAt(0).toUpperCase() + tab.slice(1)}Content`);
    });
    
    if (tab !== 'alliances' && this.castlePanel) {
        this.castlePanel.style.display = 'none';
    }
    
    this.applyFilters();
    
    if (tab === 'alliances') {
        this.updateAlliancesList();
    } else if (tab === 'domains') {
        this.updateDomainsList();
    } else {
        this.highlightedDomains.clear();
    }
}
    
onObjectClick(obj, event) {
    if (document.getElementById('highlightMode').checked && obj.type === 'player') {
        if (this.selectedPlayers.has(obj)) this.selectedPlayers.delete(obj);
        else this.selectedPlayers.add(obj);
        this.updateHighlightCount();
        return;
    }
    this.showModal(obj);
}

clearHighlights() {
    this.selectedPlayers.clear();
    this.updateHighlightCount();
}

updateHighlightCount() {
    const button = document.getElementById('clearHighlights');
    button.disabled = this.selectedPlayers.size === 0;
    button.textContent = `Снять метки (${this.selectedPlayers.size})`;
}

    showModal(obj) {
        const modal = document.getElementById('objectModal');
        const title = document.getElementById('modalTitle');
        const info = document.getElementById('modalInfo');
        
        if (!modal || !title || !info) return;
        
        let infoHtml = '';
        
        if (obj.type === 'player') {
            title.textContent = 'Информация об игроке';
            
            const alliance = this.playerAlliances.get(obj.playerName || obj.castleName || obj.name) || 'Не указан';
            
            infoHtml = `
                <p><strong>Координаты:</strong> X:${obj.x}, Y:${obj.y}</p>
                <p><strong>Замок:</strong> ${obj.castleName || obj.name}</p>
                <p><strong>Игрок:</strong> ${obj.playerName || 'Не указан'}</p>
                ${obj.rating ? `<p><strong>Рейтинг:</strong> ${obj.rating}</p>` : ''}
                <p><strong>Альянс:</strong> ${alliance}</p>
                ${obj.race ? `<p><strong>Раса:</strong> ${obj.race}</p>` : ''}
            `;
        } else if (obj.type === 'domain') {
            title.textContent = 'Информация о владении';
            const domainName = this.typeNames[obj.domainType] || obj.name;
            
            infoHtml = `
                <p><strong>Координаты:</strong> X:${obj.x}, Y:${obj.y}</p>
                <p><strong>Тип объекта:</strong> ${domainName}</p>
            `;
        }
        
        info.innerHTML = infoHtml;
        modal.classList.add('active');
    }
    
hideModal() {
    const modal = document.getElementById('objectModal');
    if (modal) {
        modal.classList.remove('active');
    }
    this.selectedObject = null;
}
    
    copyCoordinates() {
        if (this.selectedObject) {
            const text = `[${this.selectedObject.x}, ${this.selectedObject.y}]`;
            navigator.clipboard.writeText(text).then(() => {
                this.showNotification('Координаты скопированы!', 'success');
            }).catch(err => {
                this.showNotification('Ошибка копирования', 'error');
            });
        }
    }
    
    goToSelectedLocation() {
        if (this.selectedObject) {
            this.scrollToCoordinates(this.selectedObject.x, this.selectedObject.y);
            this.hideModal();
        }
    }
    
    scrollToCoordinates(x, y) {
        const gridSize = this.cellSize * this.zoom;
        const canvasWidth = this.canvas.width;
        const canvasHeight = this.canvas.height;
        
        this.offsetX = canvasWidth / 2 - x * gridSize;
        this.offsetY = canvasHeight / 2 - (this.mapSize - y) * gridSize;
    }
    
showCastleInfo(castle) {
    if (this.currentTab !== 'alliances') return;
    
    const infoPanel = document.getElementById('castleInfo');
    if (!infoPanel) return;
    
    const alliance = this.playerAlliances.get(castle.playerName || castle.castleName || castle.name) || 'БЕЗ АЛЬЯНСА';
    const rating = castle.rating || 'N/A';
    
    infoPanel.innerHTML = `
        <div style="font-size: 12px;">
            <div><strong>Координаты:</strong> [${castle.x}, ${castle.y}]</div>
            <div><strong>Игрок:</strong> ${castle.playerName || castle.castleName || castle.name}</div>
            <div><strong>Альянс:</strong> ${alliance}</div>
            <div><strong>Рейтинг:</strong> ${rating}</div>
        </div>
    `;
    
    if (this.castlePanel) {
        this.castlePanel.style.display = 'block';
    }
    
    this.showPotentialAttackers(castle);
}
    
showPotentialAttackers(castle) {
    const attackersContainer = document.getElementById('attackersContainer');
    const attackersList = document.getElementById('attackersList');
    
    if (!attackersContainer || !attackersList) return;
    
    const radius = 30;
    const castleAlliance = this.playerAlliances.get(castle.playerName || castle.castleName || castle.name) || 'БЕЗ АЛЬЯНСА';
   
    attackersContainer.innerHTML = '';
    
    const potentialAttackers = this.objects.filter(obj => {
        if (obj.type !== 'player') return false;
        if (obj === castle) return false;
        
        const distance = Math.sqrt(
            Math.pow(obj.x - castle.x, 2) + Math.pow(obj.y - castle.y, 2)
        );
        
        return distance <= radius;
    }).filter(attacker => {
        if (this.warMode) {
            const attackerAlliance = this.playerAlliances.get(attacker.playerName || attacker.castleName || attacker.name) || 'БЕЗ АЛЬЯНСА';
            return attackerAlliance !== castleAlliance && this.selectedAlliances.has(attackerAlliance);
        }
        return true;
    });
    
    const attackersWithDistance = potentialAttackers.map(attacker => {
        const distance = Math.sqrt(Math.pow(attacker.x - castle.x, 2) + Math.pow(attacker.y - castle.y, 2));
        return {
            ...attacker,
            distance: Math.round(distance)
        };
    }).sort((a, b) => a.distance - b.distance);
    
    let html = '';
    
    if (attackersWithDistance.length > 0) {
        // Статистика
        const distances = attackersWithDistance.map(a => a.distance);
        const nearest = Math.min(...distances);
        const farthest = Math.max(...distances);
        
        html += `
            <h5 style="margin: 0 0 8px 0; font-size: 12px; color: #ffcc00; font-weight: bold;">
                Потенциальные атакующие (30 клеток):
            </h5>
            
            <div style="
                background: rgba(76, 175, 80, 0.1);
                border: 1px solid #4CAF50;
                border-radius: 5px;
                padding: 8px;
                margin-bottom: 10px;
                font-size: 11px;
            ">
                <div><strong>Статистика:</strong></div>
                <div>Всего атакующих: ${attackersWithDistance.length}</div>
                <div>Ближайший: ${nearest} клеток</div>
            </div>
            
            <div id="attackersList" style="max-height: 450px; overflow-y: auto; padding-right: 5px;">
        `;
        
        attackersWithDistance.forEach(attacker => {
            const alliance = this.playerAlliances.get(attacker.playerName || attacker.castleName || attacker.name) || 'БЕЗ АЛЬЯНСА';
            
            let distanceColor = '#4CAF50';
            if (attacker.distance <= 10) distanceColor = '#ff4444';
            else if (attacker.distance <= 20) distanceColor = '#ffa500';
            
            html += `
                <div class="attacker-item" onclick="window.mapRenderer.showModal(${JSON.stringify(attacker).replace(/"/g, "'")})">
                    <strong>${attacker.playerName || attacker.castleName || attacker.name}</strong>
                    <div style="font-size: 10px; color: #ccc;">
                        Альянс: ${alliance} | Рейтинг: ${attacker.rating || 'N/A'}
                    </div>
                    <div style="font-size: 10px; color: ${distanceColor};">
                        [${attacker.x}, ${attacker.y}] - ${attacker.distance} клеток
                    </div>
                </div>
            `;
        });
        
        html += `</div>`;
    } else {
        html = `
            <h5 style="margin: 0 0 8px 0; font-size: 12px; color: #ffcc00; font-weight: bold;">
                Потенциальные атакующие (30 клеток):
            </h5>
            <div style="font-size: 11px; padding: 10px; text-align: center; color: #ccc;">
                Нет игроков в радиусе атаки
            </div>
        `;
    }
    
    attackersContainer.innerHTML = html;
}


    updateCoordinates(mouseX, mouseY) {
        const gridSize = this.cellSize * this.zoom;
        const worldX = Math.round((mouseX - this.offsetX) / gridSize);
        const worldY = this.mapSize - Math.round((mouseY - this.offsetY) / gridSize);
        
        const coordinates = document.getElementById('coordinates');
        
        if (coordinates) {
            if (worldX >= 0 && worldX <= this.mapSize && worldY >= 0 && worldY <= this.mapSize) {
                coordinates.textContent = `X: ${worldX}, Y: ${worldY}`;
            } else {
                coordinates.textContent = `X: -, Y: -`;
            }
        }
    }
    
findObjectAt(screenX, screenY) {
    const gridSize = this.cellSize * this.zoom;
    const worldX = (screenX - this.offsetX) / gridSize;
    const worldY = this.mapSize - (screenY - this.offsetY) / gridSize;
    const clickTolerance = 2.0 / this.zoom; 
    
    let closestObject = null;
    let minDistance = clickTolerance;
    
    for (const obj of this.filteredObjects) {
        const distance = Math.sqrt(
            Math.pow(obj.x - worldX, 2) + Math.pow(obj.y - worldY, 2)
        );
        
        if (distance < minDistance) {
            minDistance = distance;
            closestObject = obj;
        }
    }
    
    return closestObject;
}
    
    fitZoom() {
        const side = Math.max(1, Math.min(this.canvas.width, this.canvas.height) - 20);
        return Math.min(5, side / ((this.mapSize + 1) * this.cellSize));
    }

    zoomAt(factor, x, y) {
        const old = this.zoom;
        const minimum = this.fitZoom();
        this.zoom = Math.min(5, Math.max(minimum, old * factor));
        if (this.zoom === minimum) {
            this.centerMap();
            return;
        }
        this.offsetX = x - (x - this.offsetX) * this.zoom / old;
        this.offsetY = y - (y - this.offsetY) * this.zoom / old;
        if (this.autoSave) this.saveState();
    }

    zoomIn() {
        this.zoomAt(1.2, this.canvas.width / 2, this.canvas.height / 2);
    }

    zoomOut() {
        this.zoomAt(0.8, this.canvas.width / 2, this.canvas.height / 2);
    }

    centerMap() {
        this.offsetX = (this.canvas.width - this.mapSize * this.cellSize * this.zoom) / 2;
        this.offsetY = (this.canvas.height - this.mapSize * this.cellSize * this.zoom) / 2;
        if (this.autoSave) this.saveState();
    }
    
    centerOnObjects() {
        if (this.filteredObjects.length === 0) return;
        
        const xs = this.filteredObjects.map(obj => obj.x);
        const ys = this.filteredObjects.map(obj => obj.y);
        
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);
        
        const centerX = (minX + maxX) / 2;
        const centerY = (minY + maxY) / 2;
        
        this.offsetX = this.canvas.width / 2 - centerX * this.cellSize * this.zoom;
        this.offsetY = this.canvas.height / 2 - (this.mapSize - centerY) * this.cellSize * this.zoom;
    }
    
    clearMap() {
        if (confirm('Очистить карту? Все данные будут удалены.')) {
            this.clearState();
            this.showNotification('Карта очищена', 'success');
        }
    }
	
    
    animate() {
        this.draw();
        requestAnimationFrame(() => this.animate());
    }
    
    draw() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.ctx.fillStyle = '#1a3c27';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.drawBackground();
        
        this.drawObjects();
        this.drawHighlightedDomains();
    }
    
    async loadBackground() {
        const image = new Image();
        image.src = this.imagesPath + 'map500.png';
        try {
            await image.decode();
            // Mirror adjacent tiles so the gradient meets at matching edges.
            const tile = document.createElement('canvas');
            const w = image.naturalWidth;
            const h = image.naturalHeight;
            tile.width = 2 * w;
            tile.height = 2 * h;
            const ctx = tile.getContext('2d');
            for (const flipX of [false, true]) {
                for (const flipY of [false, true]) {
                    ctx.setTransform(flipX ? -1 : 1, 0, 0, flipY ? -1 : 1,
                        flipX ? tile.width : 0, flipY ? tile.height : 0);
                    ctx.drawImage(image, 0, 0);
                }
            }
            this.backgroundPattern = this.ctx.createPattern(tile, 'repeat');
        } catch (error) {
            console.warn('Не удалось загрузить фон карты', error);
        }
    }

    drawBackground() {
        if (!this.backgroundPattern) return;
        const ctx = this.ctx;
        const size = this.mapSize * this.cellSize;
        ctx.save();
        ctx.translate(this.offsetX, this.offsetY);
        ctx.scale(this.zoom, this.zoom);
        ctx.fillStyle = this.backgroundPattern;
        ctx.fillRect(-this.cellSize / 2, -this.cellSize / 2,
            size + this.cellSize, size + this.cellSize);
        ctx.restore();
    }

    drawObjects() {
        const gridSize = this.cellSize * this.zoom;
        
        const visibleStartX = Math.max(0, Math.floor((-this.offsetX) / gridSize) - 1);
        const visibleEndX = Math.min(this.mapSize, Math.ceil((this.canvas.width - this.offsetX) / gridSize) + 1);
        const visibleStartY = Math.max(0, this.mapSize - Math.ceil((this.canvas.height - this.offsetY) / gridSize) - 1);
        const visibleEndY = Math.min(this.mapSize, this.mapSize - Math.floor((-this.offsetY) / gridSize) + 1);
        
        const ordinary = [];
        const occupied = new Map();
        for (const obj of this.filteredObjects) {
            if (obj.x < visibleStartX || obj.x > visibleEndX || 
                obj.y < visibleStartY || obj.y > visibleEndY) {
                continue;
            }
            
            this.drawObject(obj, gridSize);
            if (this.showLabels && this.zoom >= 0.6 && obj !== this.hoveredObject &&
                !this.selectedPlayers.has(obj)) ordinary.push(obj);

        }
        
        if (this.hoveredObject) {
            this.drawHoverEffect(this.hoveredObject, gridSize);
        }
        
        if (this.selectedObject) {
            this.drawSelectionEffect(this.selectedObject, gridSize);
        }
        
        this.selectedPlayers.forEach(obj => {
            if (obj.type === 'player') {
                this.drawSelectionEffect(obj, gridSize);
            }
        });
        if (this.hoveredObject && (this.showLabels || this.selectedPlayers.has(this.hoveredObject))) {
            this.placeLabel(this.hoveredObject, gridSize, occupied, true);
        }
        for (const obj of this.selectedPlayers) {
            if (obj !== this.hoveredObject) this.placeLabel(obj, gridSize, occupied, true);
        }
        for (const obj of ordinary) this.placeLabel(obj, gridSize, occupied, false);

    }
    
drawObject(obj, gridSize) {
    const screenX = this.offsetX + obj.x * gridSize;
    const screenY = this.offsetY + (this.mapSize - obj.y) * gridSize;
    const size = Math.max(6, this.objectSize * this.zoom * 0.8);
    
    try {
        let imageKey;
        if (obj.type === 'player') {
            const playerName = obj.playerName || obj.castleName || obj.name || '';
            if (playerName.toLowerCase().includes('заброшенный замок')) {
                imageKey = '444';
            } else {
                imageKey = 'player';
            }
        } else {
            imageKey = obj.domainType || 'domain';
        }
        
        if (this.imagesLoaded && this.images[imageKey]) {
            this.ctx.drawImage(
                this.images[imageKey],
                screenX - size/2,
                screenY - size/2,
                size,
                size
            );
        } else {
            this.drawColoredCircle(obj, screenX, screenY, size);
        }
        
        if (this.warMode && obj.type === 'player' && this.currentTab === 'alliances') {
            const alliance = this.playerAlliances.get(obj.playerName || obj.castleName || obj.name) || 'БЕЗ АЛЬЯНСА';
            const allianceColor = this.allianceColors.get(alliance);
            if (allianceColor) {
                this.ctx.fillStyle = allianceColor + '40';
                this.ctx.beginPath();
                this.ctx.arc(screenX, screenY, size * 0.8, 0, Math.PI * 2);
                this.ctx.fill();
                
                this.ctx.strokeStyle = allianceColor;
                this.ctx.lineWidth = 2;
                this.ctx.stroke();
            }
        }
    } catch (error) {
        console.error('Ошибка рисования объекта:', error);
        this.ctx.fillStyle = '#ff0000';
        this.ctx.beginPath();
        this.ctx.arc(screenX, screenY, size/2, 0, Math.PI * 2);
        this.ctx.fill();
    }
}  
    drawColoredCircle(obj, x, y, size) {
        let color;
        if (obj.type === 'player') {
            if (obj.alliance) {
                const hash = this.hashString(obj.alliance);
                color = `hsl(${hash % 360}, 70%, 50%)`;
            } else {
                color = '#ff4444';
            }
        } else {
            const hash = this.hashString(obj.domainType || obj.name || '');
            color = `hsl(${hash % 360}, 80%, 60%)`;
        }
        
        this.ctx.strokeStyle = 'white';
        this.ctx.lineWidth = 0.5;
        this.ctx.beginPath();
        this.ctx.arc(x, y, size/2, 0, Math.PI * 2);
        this.ctx.stroke();
        
        this.ctx.fillStyle = color;
        this.ctx.beginPath();
        this.ctx.arc(x, y, size/2, 0, Math.PI * 2);
        this.ctx.fill();
    }
    
    placeLabel(obj, gridSize, occupied, priority) {
        const x = this.offsetX + obj.x * gridSize;
        const y = this.offsetY + (this.mapSize - obj.y) * gridSize;
        const {width, height} = this.canvas;
        if (x < 0 || y < 0 || x > width || y > height) return;
        const name = obj.type === 'player' ? obj.playerName || obj.castleName || obj.name :
            this.typeNames[obj.domainType] || obj.name;
        if (!name) return;
        const font = Math.max(priority ? 11 : 2, 2.75 * this.zoom);
        const limit = this.zoom > 1.2 ? 20 : 10;
        const title = !priority && name.length > limit ? name.slice(0, limit) + '…' : name;
        const lines = [[title, font, this.selectedPlayers.has(obj) ? '#ffea75' : '#fff']];
        if (priority) lines.push([`[${obj.x}, ${obj.y}]`, font * 0.85, '#fff']);
        else if (obj.type === 'player' && obj.rating && this.zoom > 1.5) {
            lines.push([String(obj.rating), Math.max(7, font * 0.8), '#ffe477']);
        }
        let w = 0, h = 0;
        for (const [text, size] of lines) {
            this.ctx.font = `${size}px Arial`;
            const pad = Math.max(1, size * 0.35);
            w = Math.max(w, this.ctx.measureText(text).width + 2 * pad + 4);
            h += size + pad + 3;
        }
        if (w > width || h > height) return;
        const gap = Math.max(priority ? 9 : 4, this.objectSize * this.zoom * 0.45) + 2;
        const center = Math.min(width - w/2, Math.max(w/2, x));
        const rows = priority ? Math.ceil(height / h) + 1 : 2;
        for (let row = 0; row < rows; row++) {
            for (const top of [y + gap + row*h, y - gap - (row+1)*h]) {
                const t = Math.max(0, Math.min(height-h, top));
                const columns = priority ? Math.ceil(width / w) : 0;
                for (let k = 0; k <= columns * 2; k++) {
                    const shift = Math.ceil(k/2) * (k % 2 ? w : -w);
                    const left = Math.max(0, Math.min(width-w, center + shift - w/2));
                    const box = {left, right:left+w, top:t, bottom:t+h};
                    if (!this.reserveLabel(box, occupied)) continue;
                    const mid = left+w/2;
                    if (row || k || Math.abs(mid-x) > 4 || top < y || t !== top) {
                        this.ctx.strokeStyle = priority ? '#ffde55' : '#46505b';
                        this.ctx.lineWidth = 1;
                        this.ctx.beginPath();
                        this.ctx.moveTo(x,y);
                        this.ctx.lineTo(Math.max(left, Math.min(x,left+w)), Math.max(t, Math.min(y,t+h)));
                        this.ctx.stroke();
                    }
                    let lineY = t+1;
                    for (const [text,size,color] of lines) {
                        this.drawCaption(text,mid,lineY,size,color);
                        lineY += size + Math.max(1,size*0.35) + 3;
                    }
                    return;
                }
            }
        }
    }

    reserveLabel(box, occupied) {
        // Only check labels sharing a 64-pixel screen tile.
        const keys = [];
        for (let x = Math.floor(box.left/64); x <= Math.floor(box.right/64); x++) {
            for (let y = Math.floor(box.top/64); y <= Math.floor(box.bottom/64); y++) {
                const key = x + ',' + y;
                const bucket = occupied.get(key);
                if (bucket?.some(b => box.left < b.right && box.right > b.left &&
                    box.top < b.bottom && box.bottom > b.top)) return false;
                keys.push(key);
            }
        }
        for (const key of keys) {
            if (!occupied.has(key)) occupied.set(key, []);
            occupied.get(key).push(box);
        }
        return true;
    }

    drawCaption(text, x, top, fontSize, color = '#fff') {
        const ctx = this.ctx;
        ctx.save();
        ctx.font = `${fontSize}px Arial`;
        const pad = Math.max(1, fontSize * 0.35);
        const width = ctx.measureText(text).width + 2 * pad;
        const height = fontSize + pad;
        ctx.beginPath();
        ctx.roundRect(x - width / 2, top, width, height, height * 0.22);
        ctx.fillStyle = 'rgba(36, 42, 50, 0.9)';
        ctx.fill();
        ctx.strokeStyle = '#101318';
        ctx.lineWidth = Math.max(0.5, fontSize / 14);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.fillText(text, x, top + height / 2);
        ctx.restore();
    }

    drawHoverEffect(obj, gridSize) {
        const screenX = this.offsetX + obj.x * gridSize;
        const screenY = this.offsetY + (this.mapSize - obj.y) * gridSize;
        const size = Math.max(6, this.objectSize * this.zoom);
        
        this.ctx.strokeStyle = '#ffff00';
        this.ctx.lineWidth = 1;
        this.ctx.beginPath();
        this.ctx.arc(screenX, screenY, size * 0.6, 0, Math.PI * 2);
        this.ctx.stroke();
        
    }

    drawSelectionEffect(obj, gridSize) {
        const screenX = this.offsetX + obj.x * gridSize;
        const screenY = this.offsetY + (this.mapSize - obj.y) * gridSize;
        const size = Math.max(6, this.objectSize * this.zoom);
        
        const pulse = (Math.sin(Date.now() / 300) + 1) * 0.3;
        this.ctx.strokeStyle = `rgba(255, 255, 0, ${0.7 + pulse})`;
        this.ctx.lineWidth = 3;
        this.ctx.beginPath();
        this.ctx.arc(screenX, screenY, Math.max(7, size * 0.7), 0, Math.PI * 2);
        this.ctx.stroke();
        
        this.ctx.fillStyle = `rgba(255, 255, 0, ${0.48 + pulse * 0.15})`;
        this.ctx.beginPath();
        this.ctx.arc(screenX, screenY, Math.max(6, size * 0.5), 0, Math.PI * 2);
        this.ctx.fill();
    }
    
    drawHighlightedDomains() {
        if (this.highlightedDomains.size === 0) return;
        
        const gridSize = this.cellSize * this.zoom;
        const ctx = this.ctx;
        
        this.objects.forEach(obj => {
            if (obj.type === 'domain' && this.highlightedDomains.has(`${obj.x},${obj.y}`)) {
                const screenX = this.offsetX + obj.x * gridSize;
                const screenY = this.offsetY + (this.mapSize - obj.y) * gridSize;
                const size = Math.max(8, 16 * this.zoom);
                
                ctx.strokeStyle = '#ffff00';
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.arc(screenX, screenY, size * 0.8, 0, Math.PI * 2);
                ctx.stroke();
                
                ctx.fillStyle = 'rgba(255, 255, 0, 0.2)';
                ctx.beginPath();
                ctx.arc(screenX, screenY, size * 0.8, 0, Math.PI * 2);
                ctx.fill();
                
                if (this.zoom > 0.5) {
                    ctx.fillStyle = '#ffff00';
                    ctx.font = `${Math.max(10, 12 * this.zoom)}px Arial`;
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText('★', screenX, screenY);
                }
            }
        });
    }
    
    hashString(str) {
        if (!str) return 0;
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            hash = ((hash << 5) - hash) + str.charCodeAt(i);
            hash |= 0;
        }
        return Math.abs(hash);
    }
    
    escapeId(name) {
        return name.replace(/[^a-zA-Z0-9]/g, '_');
    }
setupMobileNavigation() {
    const toggleBtn = document.getElementById('togglePanelBtn');
    const infoPanel = document.querySelector('.info-panel');
    
    if (!toggleBtn || !infoPanel) return;
    
    const checkMobile = () => {
        if (window.innerWidth <= 768) {
            toggleBtn.style.display = 'block';
        } else {
            toggleBtn.style.display = 'none';
            infoPanel.classList.remove('collapsed');
            toggleBtn.classList.remove('close');
            toggleBtn.textContent = '☰';
        }
    };
    
    checkMobile();
    
    const togglePanel = () => {
        infoPanel.classList.toggle('collapsed');
        toggleBtn.classList.toggle('close');
        toggleBtn.textContent = infoPanel.classList.contains('collapsed') ? '☰' : '✕';
    };
    
    toggleBtn.addEventListener('click', togglePanel);
    
    const tabs = document.querySelectorAll('.tab-button');
    tabs.forEach(tab => {
        tab.removeEventListener('click', togglePanel);

    });

    window.addEventListener('resize', checkMobile);
}

}



document.addEventListener('DOMContentLoaded', () => {
    try {
        window.mapRenderer = new MapRenderer();
        
        window.addEventListener('resize', () => {
            if (window.mapRenderer) {
                window.mapRenderer.resizeCanvas();
            }
        });
        
        window.addEventListener('beforeunload', () => {
            if (window.mapRenderer && window.mapRenderer.autoSave) {
                window.mapRenderer.saveState();
            }
        });
        
        console.log('MapRenderer успешно инициализирован');
    } catch (error) {
        console.error('Ошибка инициализации MapRenderer:', error);
        const overlay = document.getElementById('loadingOverlay');
        if (overlay) {
            overlay.innerHTML = `
                <div style="color: #f44336; text-align: center;">
                    <h3>Ошибка загрузки</h3>
                    <p>${error.message}</p>
                    <p>Попробуйте обновить страницу</p>
                </div>
            `;
        }
    }
});