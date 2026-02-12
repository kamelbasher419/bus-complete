import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getDatabase, ref, set, onValue, update, remove, get } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";

// إعدادات Firebase
const firebaseConfig = {
    apiKey: "AIzaSyA9xiFkVcgA--FDErw_3nCsSwzrwbGkVDk",
    authDomain: "bus-complete-cfffd.firebaseapp.com",
    projectId: "bus-complete-cfffd",
    storageBucket: "bus-complete-cfffd.firebasestorage.app",
    messagingSenderId: "290153589576",
    appId: "1:290153589576:web:b5c6eb96574f8ab28aa17d",
    measurementId: "G-WX1KVR6839",
    databaseURL: "https://bus-complete-cfffd-default-rtdb.firebaseio.com"
};

// تشغيل Firebase
const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

// اختبار اتصال Firebase
async function testFirebaseConnection() {
    const statusDiv = document.getElementById('firebase-status');
    const statusText = document.getElementById('firebase-status-text');
    
    try {
        console.log('🔍 Testing Firebase connection...');
        
        if (statusDiv && statusText) {
            statusDiv.style.display = 'block';
            statusDiv.className = 'firebase-status firebase-status-checking';
            statusText.textContent = '🔍 Checking Firebase connection...';
        }
        
        const testRef = ref(db, 'test/connection');
        await set(testRef, {
            timestamp: Date.now(),
            message: 'Firebase connection test'
        });
        
        console.log('✅ Firebase connection successful!');
        
        // حذف البيانات التجريبية
        await remove(testRef);
        
        if (statusDiv && statusText) {
            statusDiv.className = 'firebase-status firebase-status-success';
            statusText.textContent = '✅ Firebase Connected';
            setTimeout(() => {
                statusDiv.style.display = 'none';
            }, 3000);
        }
        
        return true;
    } catch (error) {
        console.error('❌ Firebase connection failed:', error);
        console.error('Error code:', error.code);
        console.error('Error message:', error.message);
        
        if (statusDiv && statusText) {
            statusDiv.className = 'firebase-status firebase-status-error';
            statusText.textContent = `❌ Firebase Error: ${error.code || 'Connection Failed'}`;
        }
        
        // عرض رسالة خطأ للمستخدم
        setTimeout(() => {
            showError(`Firebase connection failed: ${error.message || error.code}. Check console for details.`);
        }, 1000);
        
        return false;
    }
}

// متغيرات اللعبة
let currentRoomCode = null;
let myNickname = "";
let isHost = false;
let myPlayerId = null;
let roomListener = null;
let playersListener = null;
let gameTimer = null;
let timerStartTime = null;
let totalScores = {}; // النقاط التراكمية
let selectedRounds = 5; // Default to 5 rounds
let currentRound = 1; // Track current round number

// توليد ID فريد للاعب
function generatePlayerId() {
    return 'player_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}

// دالة التنقل بين الشاشات
function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const screen = document.getElementById(screenId);
    if (screen) {
        screen.classList.add('active');
    }
}

// عرض رسالة خطأ
function showError(message) {
    const errorDiv = document.getElementById('error-message');
    if (errorDiv) {
        errorDiv.textContent = message;
        errorDiv.classList.add('show');
        setTimeout(() => {
            errorDiv.classList.remove('show');
        }, 5000);
    } else {
        alert(message);
    }
}

// Toast Notification
function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    if (!toast) return;
    
    toast.textContent = message;
    toast.className = `toast toast-${type} show`;
    
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

// نسخ كود الغرفة
function copyRoomCode() {
    if (!currentRoomCode) return;
    
    navigator.clipboard.writeText(currentRoomCode).then(() => {
        showToast('Room code copied!', 'success');
    }).catch(() => {
        showToast('Failed to copy', 'error');
    });
}

// ============================================
// 0. إعداد محدد عدد الجولات (Rounds Selector)
// ============================================
function setupRoundsSelector() {
    const roundsBtns = document.querySelectorAll('.rounds-btn');
    const selectedDisplay = document.getElementById('selected-rounds-display');
    
    if (!roundsBtns || roundsBtns.length === 0) {
        setTimeout(setupRoundsSelector, 100);
        return;
    }
    
    // Set default selection to 5 rounds
    const defaultBtn = document.querySelector('.rounds-btn[data-rounds="5"]');
    if (defaultBtn) {
        defaultBtn.classList.add('selected');
    }
    
    roundsBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            
            // Remove selected class from all buttons
            roundsBtns.forEach(b => b.classList.remove('selected'));
            
            // Add selected class to clicked button
            btn.classList.add('selected');
            
            // Update global variable
            selectedRounds = parseInt(btn.getAttribute('data-rounds'));
            
            // Update display
            if (selectedDisplay) {
                selectedDisplay.textContent = `Selected: ${selectedRounds} Rounds`;
            }
            
            showToast(`${selectedRounds} rounds selected!`, 'info');
        });
    });
}

// ============================================
// 1. إنشاء الغرفة (Create Room) - محسّن
// ============================================
function setupCreateRoom() {
    const createBtn = document.getElementById('create-btn');
    if (!createBtn) {
        setTimeout(setupCreateRoom, 100);
        return;
    }
    
    createBtn.addEventListener('click', async () => {
        const nicknameInput = document.getElementById('create-nickname');
        if (!nicknameInput) return;
        
        myNickname = nicknameInput.value.trim();
        if (!myNickname) {
            showError('Please enter your nickname!');
            return;
        }

        const roomCode = Math.floor(1000 + Math.random() * 9000).toString();
        currentRoomCode = roomCode;
        isHost = true;
        myPlayerId = generatePlayerId();
        currentRound = 1; // Reset to round 1

        createBtn.disabled = true;
        createBtn.textContent = 'Creating...';

        // الانتقال لصفحة الانتظار فوراً
        showScreen('waiting-room');
        
        const roomCodeDisplay = document.getElementById('room-code-display');
        const hostControls = document.getElementById('host-controls');
        const playerWaiting = document.getElementById('player-waiting');
        
        if (roomCodeDisplay) roomCodeDisplay.textContent = roomCode;
        if (hostControls) hostControls.style.display = 'block';
        if (playerWaiting) playerWaiting.style.display = 'none';

        try {
            // إنشاء الغرفة مع عدد الجولات
            const roomRef = ref(db, `rooms/${roomCode}`);
            await set(roomRef, {
                hostId: myPlayerId,
                hostNickname: myNickname,
                gameState: 'lobby',
                targetLetter: '',
                roundStarted: false,
                stopClicked: false,
                createdAt: Date.now(),
                roundNumber: 0,
                totalRounds: selectedRounds,  // NEW: Store total rounds
                currentRound: 1  // NEW: Track current round
            });
            
            // إضافة المضيف
            const playersRef = ref(db, `rooms/${roomCode}/players/${myPlayerId}`);
            await set(playersRef, {
                nickname: myNickname,
                isHost: true,
                joinedAt: Date.now()
            });
            
            // تهيئة النقاط التراكمية
            totalScores = {};
            totalScores[myPlayerId] = 0;
            
            // بدء مراقبة التغييرات
            listenToRoom(roomCode);
            
            // تحديث قائمة اللاعبين فوراً
            const playerListUI = document.getElementById('player-list');
            const playerCountUI = document.getElementById('player-count');
            if (playerListUI) {
                playerListUI.innerHTML = '';
                const li = document.createElement('li');
                li.textContent = myNickname;
                li.classList.add('host');
                playerListUI.appendChild(li);
            }
            if (playerCountUI) {
                playerCountUI.textContent = '1';
            }
            
            showToast(`Room created with ${selectedRounds} rounds!`, 'success');
            
        } catch (error) {
            console.error('Error creating room:', error);
            showError('Failed to create room: ' + error.message);
            showToast('Failed to create room', 'error');
            
            // العودة للصفحة الرئيسية في حالة الخطأ
            setTimeout(() => {
                showScreen('lobby-screen');
                currentRoomCode = null;
                isHost = false;
                myPlayerId = null;
            }, 2000);
        } finally {
            createBtn.disabled = false;
            createBtn.textContent = 'Create Room';
        }
    });
}

// ============================================
// 2. الانضمام للغرفة (Join Room)
// ============================================
function setupJoinRoom() {
    const joinBtn = document.getElementById('join-btn');
    if (!joinBtn) {
        setTimeout(setupJoinRoom, 100);
        return;
    }
    
    joinBtn.addEventListener('click', async () => {
        const code = document.getElementById('join-code').value.trim();
        myNickname = document.getElementById('join-nickname').value.trim();
        
        if (!code || code.length !== 4) {
            showError('Please enter a valid 4-digit room code!');
            return;
        }
        if (!myNickname) {
            showError('Please enter your nickname!');
            return;
        }

        joinBtn.disabled = true;
        joinBtn.textContent = 'Joining...';

        try {
            const roomRef = ref(db, `rooms/${code}`);
            const snapshot = await get(roomRef);
            const room = snapshot.val();
            
            if (!room) {
                showError('Room not found!');
                return;
            }

            if (room.gameState !== 'lobby' && room.gameState !== 'setup') {
                showError('Game has already started!');
                return;
            }

            currentRoomCode = code;
            isHost = false;
            myPlayerId = generatePlayerId();

            const playersRef = ref(db, `rooms/${code}/players/${myPlayerId}`);
            await set(playersRef, {
                nickname: myNickname,
                isHost: false,
                joinedAt: Date.now()
            });

            totalScores[myPlayerId] = 0;

            showScreen('waiting-room');
            const roomCodeDisplay = document.getElementById('room-code-display');
            const hostControls = document.getElementById('host-controls');
            const playerWaiting = document.getElementById('player-waiting');
            
            if (roomCodeDisplay) roomCodeDisplay.textContent = code;
            if (hostControls) hostControls.style.display = 'none';
            if (playerWaiting) playerWaiting.style.display = 'block';
            
            listenToRoom(code);
            showToast('Joined room successfully!', 'success');
        } catch (error) {
            console.error('Error joining room:', error);
            showError('Failed to join room: ' + error.message);
        } finally {
            joinBtn.disabled = false;
            joinBtn.textContent = 'Join Room';
        }
    });
}

// ============================================
// 3. اختيار الحرف (Host Only) - مع عجلة عشوائية
// ============================================

// Letters for the wheel - ARABIC LETTERS ONLY
const WHEEL_LETTERS = ['ا', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي'];

function setupLetterWheel() {
    const spinWheelBtn = document.getElementById('spin-wheel-btn');
    if (!spinWheelBtn) {
        setTimeout(setupLetterWheel, 100);
        return;
    }

    spinWheelBtn.addEventListener('click', () => {
        if (!isHost || !currentRoomCode) {
            showError('Only host can spin the wheel!');
            return;
        }

        spinLetterWheel();
    });

    // Also setup the manual set button
    setupSetLetter();
}

function spinLetterWheel() {
    const spinBtn = document.getElementById('spin-wheel-btn');
    const wheel = document.querySelector('.wheel');
    const letterWheel = document.getElementById('letter-wheel');

    if (!wheel || !spinBtn) return;

    spinBtn.disabled = true;
    spinBtn.textContent = '🎯 SPINNING...';
    letterWheel.style.display = 'flex';

    // Create wheel letters if not already created
    const wheelLettersDiv = document.querySelector('.wheel-letters');
    if (wheelLettersDiv && wheelLettersDiv.children.length === 0) {
        createWheelLetters(wheelLettersDiv);
    }

    // Generate random rotation and letter
    const spins = 5 + Math.random() * 5; // 5-10 full rotations
    const randomIndex = Math.floor(Math.random() * WHEEL_LETTERS.length);
    const selectedLetter = WHEEL_LETTERS[randomIndex];
    const degreesPerLetter = 360 / WHEEL_LETTERS.length;
    const finalDegrees = spins * 360 + randomIndex * degreesPerLetter;

    wheel.style.animation = 'none';
    wheel.offsetHeight; // Trigger reflow
    wheel.style.transform = `rotate(${finalDegrees}deg)`;
    wheel.classList.add('spinning');

    setTimeout(async () => {
        wheel.classList.remove('spinning');

        // Save the letter to Firebase
        try {
            const roomRef = ref(db, `rooms/${currentRoomCode}`);
            await update(roomRef, {
                targetLetter: selectedLetter,
                gameState: 'setup'
            });

            const currentLetterDisplay = document.getElementById('current-letter-display');
            const startRoundBtn = document.getElementById('start-round-btn');

            if (currentLetterDisplay) {
                currentLetterDisplay.textContent = `🎯 الحرف الحالي: ${selectedLetter}`;
            }
            if (startRoundBtn) {
                startRoundBtn.disabled = false;
            }

            showToast(`🎯 تم اختيار: ${selectedLetter}!`, 'success');
            letterWheel.style.display = 'none';
        } catch (error) {
            console.error('Error spinning wheel:', error);
            showError('Failed to spin wheel.');
        } finally {
            spinBtn.disabled = false;
            spinBtn.textContent = '🎯 SPIN WHEEL';
        }
    }, 3000);
}

function createWheelLetters(wheelLettersDiv) {
    const degreesPerLetter = 360 / WHEEL_LETTERS.length;
    const radius = 90; // Distance from center

    WHEEL_LETTERS.forEach((letter, index) => {
        const angle = (index * degreesPerLetter) + (degreesPerLetter / 2) - 90;
        const radian = (angle * Math.PI) / 180;
        const x = Math.cos(radian) * radius;
        const y = Math.sin(radian) * radius;

        const letterElement = document.createElement('div');
        letterElement.textContent = letter;
        letterElement.style.position = 'absolute';
        letterElement.style.width = '30px';
        letterElement.style.height = '30px';
        letterElement.style.display = 'flex';
        letterElement.style.alignItems = 'center';
        letterElement.style.justifyContent = 'center';
        letterElement.style.left = '50%';
        letterElement.style.top = '50%';
        letterElement.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
        letterElement.style.fontSize = '16px';
        letterElement.style.fontWeight = 'bold';
        letterElement.style.color = 'white';
        letterElement.style.textShadow = '2px 2px 4px rgba(0, 0, 0, 0.8)';

        wheelLettersDiv.appendChild(letterElement);
    });
}

// ============================================
// 3b. اختيار الحرف يدويا (Host Only) - ARABIC LETTERS ONLY
// ============================================
function setupSetLetter() {
    const setLetterBtn = document.getElementById('set-letter-btn');
    if (!setLetterBtn) {
        setTimeout(setupSetLetter, 100);
        return;
    }
    
    setLetterBtn.addEventListener('click', async () => {
        if (!isHost || !currentRoomCode) return;
        
        const letter = document.getElementById('target-letter-input').value.trim();
        if (!letter || letter.length !== 1 || !WHEEL_LETTERS.includes(letter)) {
            showError('الرجاء إدخال حرف عربي صحيح! (من العجلة)');
            return;
        }

        try {
            const roomRef = ref(db, `rooms/${currentRoomCode}`);
            await update(roomRef, {
                targetLetter: letter,
                gameState: 'setup'
            });
            
            const currentLetterDisplay = document.getElementById('current-letter-display');
            const startRoundBtn = document.getElementById('start-round-btn');
            
            if (currentLetterDisplay) {
                currentLetterDisplay.textContent = `الحرف الحالي: ${letter}`;
            }
            if (startRoundBtn) {
                startRoundBtn.disabled = false;
            }
            showToast(`تم تعيين الحرف: ${letter}`, 'success');
        } catch (error) {
            console.error('Error setting target letter:', error);
            showError('Failed to set target letter.');
        }
    });
}

// ============================================
// 3c. إعداد Force Start - بدء الجولة فوراً
// ============================================
function setupForceStart() {
    const forceStartBtn = document.getElementById('force-start-btn');
    if (!forceStartBtn) {
        setTimeout(setupForceStart, 100);
        return;
    }

    forceStartBtn.addEventListener('click', async () => {
        if (!isHost || !currentRoomCode) return;

        // Require at least a letter to be set
        const roomRef = ref(db, `rooms/${currentRoomCode}`);
        const snapshot = await get(roomRef);
        const room = snapshot.val();

        if (!room.targetLetter) {
            showError('الرجاء اختيار حرف مستهدف أولاً!');
            return;
        }

        try {
            await update(roomRef, {
                gameState: 'playing',
                roundStarted: true,
                stopClicked: false,
                roundStartTime: Date.now(),
                roundNumber: (room.roundNumber || 0) + 1
            });

            const submissionsRef = ref(db, `rooms/${currentRoomCode}/submissions`);
            remove(submissionsRef).catch(() => {});

            startTimer();
            showToast('⚡ Game started now!', 'success');
        } catch (error) {
            console.error('Error force starting round:', error);
            showError('Failed to force start round.');
        }
    });
}

// ============================================
// 4. بدء الجولة (Host Only) - مع Timer
// ============================================
function setupStartRound() {
    const startRoundBtn = document.getElementById('start-round-btn');
    if (!startRoundBtn) {
        setTimeout(setupStartRound, 100);
        return;
    }
    
    startRoundBtn.addEventListener('click', async () => {
        if (!isHost || !currentRoomCode) return;

        try {
            const roomRef = ref(db, `rooms/${currentRoomCode}`);
            const snapshot = await get(roomRef);
            const room = snapshot.val();
            
            await update(roomRef, {
                gameState: 'playing',
                roundStarted: true,
                stopClicked: false,
                roundStartTime: Date.now(),
                roundNumber: (room.roundNumber || 0) + 1
            });
            
            const submissionsRef = ref(db, `rooms/${currentRoomCode}/submissions`);
            remove(submissionsRef).catch(() => {});
            
            startTimer();
            showToast('Round started!', 'success');
        } catch (error) {
            console.error('Error starting round:', error);
            showError('Failed to start round.');
        }
    });
}

// Timer للجولة
function startTimer() {
    timerStartTime = Date.now();
    const timerDisplay = document.getElementById('timer');
    
    if (gameTimer) {
        clearInterval(gameTimer);
    }
    
    gameTimer = setInterval(() => {
        if (!timerStartTime) return;
        
        const elapsed = Math.floor((Date.now() - timerStartTime) / 1000);
        const minutes = Math.floor(elapsed / 60);
        const seconds = elapsed % 60;
        
        if (timerDisplay) {
            timerDisplay.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
        }
    }, 1000);
}

function stopTimer() {
    if (gameTimer) {
        clearInterval(gameTimer);
        gameTimer = null;
    }
    timerStartTime = null;
}

// ============================================
// 5. حفظ الإجابات مع Progress Indicator
// ============================================
const answerInputs = {
    boy: null,
    girl: null,
    country: null,
    food: null,
    city: null
};

function setupAnswerInputs() {
    answerInputs.boy = document.getElementById('answer-boy');
    answerInputs.girl = document.getElementById('answer-girl');
    answerInputs.country = document.getElementById('answer-country');
    answerInputs.food = document.getElementById('answer-food');
    answerInputs.city = document.getElementById('answer-city');

    Object.keys(answerInputs).forEach(category => {
        const input = answerInputs[category];
        if (input) {
            let saveTimeout;
            input.addEventListener('input', () => {
                clearTimeout(saveTimeout);
                updateProgress();
                saveTimeout = setTimeout(() => {
                    saveAnswersToFirebase();
                }, 500);
            });
        }
    });
}

// تحديث مؤشر التقدم
function updateProgress() {
    const categories = Object.keys(answerInputs);
    const filled = categories.filter(cat => {
        const input = answerInputs[cat];
        return input && input.value.trim().length > 0;
    }).length;
    
    const progress = (filled / categories.length) * 100;
    const progressFill = document.getElementById('progress-fill');
    const progressText = document.getElementById('progress-text');
    const busCompleteBtn = document.getElementById('bus-complete-btn');
    
    if (progressFill) {
        progressFill.style.width = `${progress}%`;
    }
    
    if (progressText) {
        if (filled === categories.length) {
            progressText.textContent = 'All categories filled! Ready to submit.';
            if (progressFill) progressFill.style.backgroundColor = '#28a745';
        } else {
            progressText.textContent = `${filled}/${categories.length} categories filled`;
            if (progressFill) progressFill.style.backgroundColor = '#667eea';
        }
    }
    
    if (busCompleteBtn) {
        busCompleteBtn.disabled = filled < categories.length;
    }
}

function saveAnswersToFirebase() {
    if (!currentRoomCode || !myPlayerId) return;
    
    const answers = {
        boy: answerInputs.boy ? answerInputs.boy.value.trim() : '',
        girl: answerInputs.girl ? answerInputs.girl.value.trim() : '',
        country: answerInputs.country ? answerInputs.country.value.trim() : '',
        food: answerInputs.food ? answerInputs.food.value.trim() : '',
        city: answerInputs.city ? answerInputs.city.value.trim() : ''
    };

    const submissionRef = ref(db, `rooms/${currentRoomCode}/submissions/${myPlayerId}`);
    update(submissionRef, {
        nickname: myNickname,
        answers: answers,
        lastUpdated: Date.now()
    }).catch((error) => {
        console.error('Error saving answers:', error);
    });
}

// ============================================
// 6. BUS COMPLETE مع Speed Bonus و Panic Timer
// ============================================

// Track who stopped first for speed bonus
let roundStoppedBy = null;
let panicTimerActive = false;
let panicTimerInterval = null;

function setupBusComplete() {
    const busCompleteBtn = document.getElementById('bus-complete-btn');
    if (!busCompleteBtn) {
        setTimeout(setupBusComplete, 100);
        return;
    }
    
    busCompleteBtn.addEventListener('click', async () => {
        if (!currentRoomCode || !myPlayerId) return;

        saveAnswersToFirebase();
        stopTimer();

        try {
            const roomRef = ref(db, `rooms/${currentRoomCode}`);
            const snapshot = await get(roomRef);
            const room = snapshot.val();

            // Check if this is the first stop for speed bonus
            const isFirstToStop = !room.stopClicked;

            await update(roomRef, {
                gameState: 'stopped',
                stopClicked: true,
                stopClickedBy: myPlayerId,
                stoppedAt: Date.now(),
                speedBonusPlayer: isFirstToStop ? myPlayerId : null
            });
            
            disableAllInputs();
            busCompleteBtn.disabled = true;
            const stoppedMessage = document.getElementById('round-stopped-message');
            
            if (isFirstToStop) {
                // Show speed bonus notification
                if (stoppedMessage) {
                    stoppedMessage.innerHTML = `<p>⚡ <strong>You got the Speed Bonus! +2 Points!</strong> 🏆</p>`;
                }
                showToast('⚡ SPEED BONUS! +2 Points! Others have 5 seconds...', 'success');
                
                // Start panic timer for other players
                startPanicTimer();
            } else {
                if (stoppedMessage) {
                    stoppedMessage.innerHTML = `<p>Round stopped! Waiting for host verification...</p>`;
                }
                showToast('Round stopped! Waiting for verification...', 'info');
            }
            
            if (stoppedMessage) stoppedMessage.style.display = 'block';
            
            if (isHost) {
                setTimeout(() => {
                    showVerificationScreen(currentRoomCode);
                }, 1500);
            }
        } catch (error) {
            console.error('Error stopping round:', error);
            showError('Failed to stop round.');
        }
    });
}

// ⚡ Speed Bonus: First player to complete gets +2 bonus points
// This is applied during verification

// 💣 Panic Timer: Countdown after first player stops
function startPanicTimer() {
    if (panicTimerActive) return;
    
    panicTimerActive = true;
    const panicTimer = document.getElementById('panic-timer');
    const panicTimerText = document.getElementById('panic-timer-text');
    const panicTimerText2 = document.getElementById('panic-timer-text-2');
    
    if (!panicTimer) return;
    
    panicTimer.style.display = 'flex';
    
    let timeLeft = 5;
    panicTimerText.textContent = timeLeft;
    panicTimerText2.textContent = timeLeft;
    
    // Play tick sound (optional - currently using silent)
    const audio = document.getElementById('panic-sound');
    
    panicTimerInterval = setInterval(() => {
        timeLeft--;
        
        if (panicTimerText) panicTimerText.textContent = timeLeft;
        if (panicTimerText2) panicTimerText2.textContent = timeLeft;
        
        // Play sound effect
        if (audio) {
            try {
                audio.currentTime = 0;
                audio.play().catch(() => {});
            } catch (e) {}
        }
        
        if (timeLeft <= 0) {
            clearInterval(panicTimerInterval);
            panicTimer.style.display = 'none';
            panicTimerActive = false;
            
            // Automatically move to verification after panic timer
            if (isHost && currentRoomCode) {
                setTimeout(() => {
                    showVerificationScreen(currentRoomCode);
                }, 500);
            }
        }
    }, 1000);
    
    // Auto-hide after 5 seconds
    setTimeout(() => {
        if (panicTimer) panicTimer.style.display = 'none';
    }, 5000);
}

function disableAllInputs() {
    Object.values(answerInputs).forEach(input => {
        if (input) input.disabled = true;
    });
    const busCompleteBtn = document.getElementById('bus-complete-btn');
    if (busCompleteBtn) busCompleteBtn.disabled = true;
}

function enableAllInputs() {
    Object.values(answerInputs).forEach(input => {
        if (input) {
            input.disabled = false;
            input.value = '';
        }
    });
    const busCompleteBtn = document.getElementById('bus-complete-btn');
    if (busCompleteBtn) busCompleteBtn.disabled = false;
    const stoppedMessage = document.getElementById('round-stopped-message');
    if (stoppedMessage) stoppedMessage.style.display = 'none';
    
    updateProgress();
}

// ============================================
// مراقبة التغييرات في الغرفة
// ============================================
function listenToRoom(roomCode) {
    if (roomListener) {
        roomListener();
        roomListener = null;
    }
    if (playersListener) {
        playersListener();
        playersListener = null;
    }

    const roomRef = ref(db, `rooms/${roomCode}`);
    roomListener = onValue(roomRef, (snapshot) => {
        const room = snapshot.val();
        if (!room) {
            showError('Room was deleted or does not exist.');
            setTimeout(() => {
                resetToLobby();
            }, 2000);
            return;
        }

        // Update round information
        if (room.totalRounds) {
            currentRound = room.currentRound || 1;
            const currentRoundDisplay = document.getElementById('current-round');
            const totalRoundsDisplay = document.getElementById('total-rounds');
            if (currentRoundDisplay) currentRoundDisplay.textContent = currentRound;
            if (totalRoundsDisplay) totalRoundsDisplay.textContent = room.totalRounds;
        }

        updatePlayerList(roomCode);

        // توزيع الحرف على جميع اللاعبين فوراً
        if (room.targetLetter) {
            // للمضيف في شاشة الانتظار
            if (isHost) {
                const currentLetterDisplay = document.getElementById('current-letter-display');
                if (currentLetterDisplay) {
                    currentLetterDisplay.textContent = `Current Letter: ${room.targetLetter}`;
                }
            }
            // لجميع اللاعبين في شاشة اللعب
            const gameTargetLetter = document.getElementById('game-target-letter');
            if (gameTargetLetter) {
                gameTargetLetter.textContent = room.targetLetter;
            }
            // إشعار عند تعيين الحرف
            if (room.gameState === 'setup' || room.gameState === 'playing') {
                showToast(`Target letter: ${room.targetLetter}`, 'info');
            }
        }

        handleGameStateChange(room, roomCode);
    }, (error) => {
        console.error('Error listening to room:', error);
        showError('Connection error. Please refresh the page.');
    });
}

function updatePlayerList(roomCode) {
    if (playersListener) {
        playersListener();
    }
    
    const playersRef = ref(db, `rooms/${roomCode}/players`);
    let previousPlayerCount = 0;
    
    playersListener = onValue(playersRef, (snapshot) => {
        const players = snapshot.val();
        if (!players) return;

        const playerList = Object.entries(players).map(([id, data]) => ({
            id,
            ...data
        }));

        const playerListUI = document.getElementById('player-list');
        const playerCountUI = document.getElementById('player-count');
        const forceStartBtn = document.getElementById('force-start-btn');
        
        if (playerListUI && playerCountUI) {
            const currentCount = playerList.length;
            
            // إشعار عند انضمام لاعب جديد
            if (currentCount > previousPlayerCount && previousPlayerCount > 0) {
                const newPlayer = playerList[playerList.length - 1];
                showToast(`${newPlayer.nickname} joined the room!`, 'info');
            }
            
            previousPlayerCount = currentCount;
            
            playerListUI.innerHTML = '';
            playerCountUI.textContent = currentCount;

            playerList.forEach(player => {
                const li = document.createElement('li');
                li.textContent = player.nickname;
                if (player.isHost) {
                    li.classList.add('host');
                }
                playerListUI.appendChild(li);
            });

            // Enable Force Start button when at least 1 player is in room (besides host)
            if (forceStartBtn && isHost) {
                forceStartBtn.disabled = currentCount < 2;  // Need host + at least 1 other player
            }
        }
    });
}

function handleGameStateChange(room, roomCode) {
    switch (room.gameState) {
        case 'lobby':
        case 'setup':
            const waitingRoom = document.getElementById('waiting-room');
            if (waitingRoom && waitingRoom.classList.contains('active')) {
                if (room.targetLetter && isHost) {
                    const currentLetterDisplay = document.getElementById('current-letter-display');
                    const startRoundBtn = document.getElementById('start-round-btn');
                    if (currentLetterDisplay) {
                        currentLetterDisplay.textContent = `Current Letter: ${room.targetLetter}`;
                    }
                    if (startRoundBtn) {
                        startRoundBtn.disabled = false;
                    }
                }
            }
            break;

        case 'playing':
            // الانتقال التلقائي لشاشة اللعب لجميع اللاعبين
            showScreen('gameplay-screen');
            
            const gameTargetLetter = document.getElementById('game-target-letter');
            const gameRoomCode = document.getElementById('game-room-code');
            
            if (gameTargetLetter) {
                gameTargetLetter.textContent = room.targetLetter || '-';
            }
            if (gameRoomCode) {
                gameRoomCode.textContent = roomCode;
            }
            
            // تفعيل الحقول فقط إذا بدأت الجولة ولم يتم إيقافها
            if (room.roundStarted && !room.stopClicked) {
                enableAllInputs();
                if (room.roundStartTime) {
                    timerStartTime = room.roundStartTime;
                    startTimer();
                }
                // إشعار ببدء الجولة
                showToast('Round started! Fill all categories!', 'success');
            } else if (room.stopClicked) {
                // إذا كانت الجولة متوقفة بالفعل، تأكد من تعطيل الحقول
                disableAllInputs();
            }
            break;

        case 'stopped':
            stopTimer();
            disableAllInputs();
            
            // عرض رسالة من أنهى اللعبة
            const stoppedMessage = document.getElementById('round-stopped-message');
            if (stoppedMessage) {
                if (room.stopClickedBy && room.stopClickedBy !== myPlayerId) {
                    // الحصول على اسم اللاعب الذي أنهى اللعبة
                    const playersRef = ref(db, `rooms/${roomCode}/players/${room.stopClickedBy}`);
                    get(playersRef).then((snapshot) => {
                        const player = snapshot.val();
                        if (player) {
                            stoppedMessage.innerHTML = `<p>⏹️ <strong>${player.nickname}</strong> stopped the round!</p>`;
                            showToast(`${player.nickname} stopped the round!`, 'info');
                        } else {
                            stoppedMessage.innerHTML = '<p>Round stopped! Waiting for host verification...</p>';
                        }
                    }).catch(() => {
                        stoppedMessage.innerHTML = '<p>Round stopped! Waiting for host verification...</p>';
                    });
                } else {
                    stoppedMessage.innerHTML = '<p>Round stopped! Waiting for host verification...</p>';
                }
                stoppedMessage.style.display = 'block';
            }
            
            if (isHost) {
                setTimeout(() => {
                    showVerificationScreen(roomCode);
                }, 1500);
            }
            break;
    }
}

// ============================================
// شاشة التحقق - جدول التحكيم
// ============================================
function showVerificationScreen(roomCode) {
    showScreen('verification-screen');
    
    const verifyLetterUI = document.getElementById('verify-letter');
    const submissionsListUI = document.getElementById('submissions-list');
    
    if (!submissionsListUI) {
        console.error('Verification screen elements not found');
        return;
    }

    const roomRef = ref(db, `rooms/${roomCode}`);
    get(ref(roomRef, 'targetLetter')).then((snapshot) => {
        const letter = snapshot.val();
        if (verifyLetterUI) {
            verifyLetterUI.textContent = letter || '-';
        }
    });

    const submissionsRef = ref(db, `rooms/${roomCode}/submissions`);
    onValue(submissionsRef, (snapshot) => {
        const submissions = snapshot.val();
        if (!submissions) {
            submissionsListUI.innerHTML = '<p>No submissions yet...</p>';
            return;
        }

        const categories = ['boy', 'girl', 'country', 'food', 'city'];
        const categoryLabels = {
            'boy': 'Boy',
            'girl': 'Girl',
            'country': 'Country',
            'food': 'Food',
            'city': 'City'
        };

        // إنشاء جدول التحكيم
        let tableHTML = `
            <div class="verification-table-container">
                <table class="verification-table">
                    <thead>
                        <tr>
                            <th>Player</th>
                            ${categories.map(cat => `<th>${categoryLabels[cat]}</th>`).join('')}
                            <th>Total</th>
                        </tr>
                    </thead>
                    <tbody>
        `;

        // إضافة صف لكل لاعب
        Object.entries(submissions).forEach(([playerId, data]) => {
            tableHTML += `
                <tr data-player-id="${playerId}">
                    <td class="player-name-cell">
                        <strong>${data.nickname}</strong>
                    </td>
            `;

            // إضافة خلايا الإجابات مع أزرار التحكم
            categories.forEach(cat => {
                const answer = (data.answers[cat] || '').trim().toLowerCase();
                tableHTML += `
                    <td class="answer-cell">
                        <div class="answer-display">${data.answers[cat] || '-'}</div>
                        <div class="score-buttons" data-category="${cat}" data-player-id="${playerId}">
                            <button class="score-btn score-btn-correct" 
                                    data-score="10" 
                                    data-category="${cat}" 
                                    data-player-id="${playerId}"
                                    title="Correct (10 points)">
                                ✅
                            </button>
                            <button class="score-btn score-btn-wrong" 
                                    data-score="0" 
                                    data-category="${cat}" 
                                    data-player-id="${playerId}"
                                    title="Wrong (0 points)">
                                ❌
                            </button>
                        </div>
                    </td>
                `;
            });

            // خلية النقاط الإجمالية
            tableHTML += `
                    <td class="total-score-cell">
                        <span class="total-score" data-player-id="${playerId}">0</span>
                    </td>
                </tr>
            `;
        });

        tableHTML += `
                    </tbody>
                </table>
            </div>
        `;

        // إضافة قسم الإجابات المشتركة
        tableHTML += `
            <div class="shared-answers-section">
                <h3>🔍 Shared Answers (5 points each)</h3>
                <div id="shared-answers-list" class="shared-answers-list"></div>
            </div>
        `;

        submissionsListUI.innerHTML = tableHTML;

        // إضافة معالج الأحداث للأزرار
        setupScoreButtons(roomCode, submissions, categories);

        // الكشف عن الإجابات المشتركة
        detectSharedAnswers(submissions, categories);

        // إضافة زر إرسال النقاط
        if (!document.getElementById('submit-scores-btn')) {
            const submitBtn = document.createElement('button');
            submitBtn.id = 'submit-scores-btn';
            submitBtn.className = 'btn btn-success btn-large';
            submitBtn.textContent = 'Submit Scores';
            submitBtn.style.marginTop = '20px';
            submitBtn.addEventListener('click', () => submitScoresFromTable(roomCode));
            submissionsListUI.appendChild(submitBtn);
        }
    });
}

// إعداد أزرار النقاط
function setupScoreButtons(roomCode, submissions, categories) {
    const scoreButtons = document.querySelectorAll('.score-btn');
    
    scoreButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const playerId = btn.getAttribute('data-player-id');
            const category = btn.getAttribute('data-category');
            const score = parseInt(btn.getAttribute('data-score'));
            
            // إزالة التحديد من الأزرار الأخرى في نفس الخلية
            const cellButtons = document.querySelectorAll(
                `.score-buttons[data-player-id="${playerId}"][data-category="${category}"] .score-btn`
            );
            cellButtons.forEach(b => b.classList.remove('active'));
            
            // تحديد الزر المضغوط
            btn.classList.add('active');
            
            // حفظ النقاط
            const scoreKey = `${playerId}_${category}`;
            if (!window.verificationScores) {
                window.verificationScores = {};
            }
            window.verificationScores[scoreKey] = score;
            
            // تحديث النقاط الإجمالية للاعب
            updatePlayerTotalScore(playerId);
        });
    });
}

// تحديث النقاط الإجمالية للاعب
function updatePlayerTotalScore(playerId) {
    if (!window.verificationScores) return;
    
    const categories = ['boy', 'girl', 'country', 'food', 'city'];
    let total = 0;
    
    categories.forEach(cat => {
        const scoreKey = `${playerId}_${cat}`;
        if (window.verificationScores[scoreKey]) {
            total += window.verificationScores[scoreKey];
        }
    });
    
    const totalScoreElement = document.querySelector(`.total-score[data-player-id="${playerId}"]`);
    if (totalScoreElement) {
        totalScoreElement.textContent = total;
    }
}

// الكشف عن الإجابات المشتركة
function detectSharedAnswers(submissions, categories) {
    const sharedAnswersList = document.getElementById('shared-answers-list');
    if (!sharedAnswersList) return;
    
    sharedAnswersList.innerHTML = '';
    
    categories.forEach(category => {
        const answersMap = {};
        
        // تجميع الإجابات المتشابهة
        Object.entries(submissions).forEach(([playerId, data]) => {
            const answer = (data.answers[category] || '').trim().toLowerCase();
            if (answer && answer !== '-') {
                if (!answersMap[answer]) {
                    answersMap[answer] = [];
                }
                answersMap[answer].push({
                    playerId: playerId,
                    nickname: data.nickname,
                    originalAnswer: data.answers[category]
                });
            }
        });
        
        // عرض الإجابات المشتركة (أكثر من لاعب واحد)
        Object.entries(answersMap).forEach(([answer, players]) => {
            if (players.length > 1) {
                const sharedItem = document.createElement('div');
                sharedItem.className = 'shared-answer-item';
                sharedItem.innerHTML = `
                    <div class="shared-answer-info">
                        <strong>${category.toUpperCase()}:</strong> "${players[0].originalAnswer}"
                        <span class="shared-count">(${players.length} players)</span>
                    </div>
                    <div class="shared-players">
                        ${players.map(p => `<span class="player-tag">${p.nickname}</span>`).join('')}
                    </div>
                    <button class="btn-shared-score" 
                            data-category="${category}" 
                            data-answer="${answer}"
                            data-players='${JSON.stringify(players.map(p => p.playerId))}'>
                        Give 5 points to all
                    </button>
                `;
                
                // إضافة معالج الأحداث
                const sharedBtn = sharedItem.querySelector('.btn-shared-score');
                sharedBtn.addEventListener('click', () => {
                    const playerIds = JSON.parse(sharedBtn.getAttribute('data-players'));
                    const category = sharedBtn.getAttribute('data-category');
                    
                    playerIds.forEach(playerId => {
                        const scoreKey = `${playerId}_${category}`;
                        if (!window.verificationScores) {
                            window.verificationScores = {};
                        }
                        window.verificationScores[scoreKey] = 5;
                        
                        // تحديث الأزرار
                        const cellButtons = document.querySelectorAll(
                            `.score-buttons[data-player-id="${playerId}"][data-category="${category}"] .score-btn`
                        );
                        cellButtons.forEach(b => b.classList.remove('active'));
                        
                        // إضافة فئة للإشارة إلى 5 نقاط
                        const answerCell = document.querySelector(
                            `tr[data-player-id="${playerId}"] td.answer-cell[data-category="${category}"]`
                        );
                        if (answerCell) {
                            answerCell.classList.add('shared-5-points');
                        }
                    });
                    
                    // تحديث النقاط الإجمالية
                    playerIds.forEach(playerId => updatePlayerTotalScore(playerId));
                    
                    sharedBtn.classList.add('applied');
                    sharedBtn.textContent = '✓ Applied (5 points each)';
                    sharedBtn.disabled = true;
                });
                
                sharedAnswersList.appendChild(sharedItem);
            }
        });
    });
    
    if (sharedAnswersList.innerHTML === '') {
        sharedAnswersList.innerHTML = '<p class="no-shared">No shared answers found.</p>';
    }
}

// إرسال النقاط من الجدول مع Speed Bonus
function submitScoresFromTable(roomCode) {
    if (!isHost) return;
    
    if (!window.verificationScores) {
        showError('Please score all answers first!');
        return;
    }
    
    const playersRef = ref(db, `rooms/${roomCode}/players`);
    const roomRef = ref(db, `rooms/${roomCode}`);
    
    // Get room data to check for speed bonus player
    get(roomRef).then((roomSnapshot) => {
        const room = roomSnapshot.val();
        const speedBonusPlayerId = room.speedBonusPlayer;
        
        return get(playersRef).then((playersSnapshot) => {
            const players = playersSnapshot.val();
            const scores = {};
            
            // حساب النقاط لكل لاعب
            Object.keys(players).forEach(playerId => {
                let playerTotal = 0;
                const categories = ['boy', 'girl', 'country', 'food', 'city'];
                
                categories.forEach(cat => {
                    const scoreKey = `${playerId}_${cat}`;
                    if (window.verificationScores[scoreKey]) {
                        playerTotal += window.verificationScores[scoreKey];
                    }
                });
                
                // ⚡ Add Speed Bonus: +2 points for first player to complete
                if (playerId === speedBonusPlayerId) {
                    playerTotal += 2;
                    showToast(`⚡ ${players[playerId].nickname} earned Speed Bonus! +2 Points!`, 'success');
                }
                
                scores[playerId] = playerTotal;
                
                // تحديث النقاط التراكمية
                if (!totalScores[playerId]) {
                    totalScores[playerId] = 0;
                }
                totalScores[playerId] += playerTotal;
            });
            
            // حفظ النقاط في Firebase
            const scoresRef = ref(db, `rooms/${roomCode}/scores`);
            return set(scoresRef, scores).then(() => {
                calculateAndShowResults(roomCode, scores);
                // مسح النقاط المؤقتة
                window.verificationScores = {};
            });
        });
    }).catch((error) => {
        console.error('Error submitting scores:', error);
        showError('Failed to submit scores.');
    });
}

// دالة submitScores القديمة - محفوظة للتوافق
function submitScores(roomCode) {
    submitScoresFromTable(roomCode);
}

function calculateAndShowResults(roomCode, scores) {
    const playersRef = ref(db, `rooms/${roomCode}/players`);
    get(playersRef).then((playersSnapshot) => {
        const players = playersSnapshot.val();
        const results = [];
        const totalResults = [];

        Object.entries(scores).forEach(([playerId, score]) => {
            const player = players[playerId];
            if (player) {
                results.push({
                    nickname: player.nickname,
                    score: score,
                    isHost: player.isHost,
                    playerId: playerId
                });
            }
        });

        // إضافة النقاط التراكمية
        Object.entries(totalScores).forEach(([playerId, totalScore]) => {
            const player = players[playerId];
            if (player) {
                totalResults.push({
                    nickname: player.nickname,
                    totalScore: totalScore,
                    isHost: player.isHost
                });
            }
        });

        results.sort((a, b) => b.score - a.score);
        totalResults.sort((a, b) => b.totalScore - a.totalScore);

        showResultsScreen(results, totalResults);

        const roomRef = ref(db, `rooms/${roomCode}`);
        
        // Check if we need to continue to next round or end game
        const nextRound = currentRound + 1;
        const roomDataToUpdate = {
            gameState: 'lobby',
            roundStarted: false,
            stopClicked: false,
            stopClickedBy: null,
            targetLetter: '',
            currentRound: nextRound  // Update to next round
        };
        
        // Get room to check total rounds
        get(roomRef).then((roomSnapshot) => {
            const room = roomSnapshot.val();
            if (room && room.totalRounds && nextRound > room.totalRounds) {
                // Game is finished - all rounds completed
                roomDataToUpdate.gameState = 'finished';
                showToast('🏆 All rounds completed! Game finished!', 'success');
            }
            
            update(roomRef, roomDataToUpdate);
        });
    });
}

function showResultsScreen(results, totalResults) {
    showScreen('results-screen');
    
    const resultsListUI = document.getElementById('results-list');
    const totalScoresDiv = document.getElementById('total-scores');
    const totalScoresList = document.getElementById('total-scores-list');
    
    if (!resultsListUI) {
        console.error('Results screen elements not found');
        return;
    }

    resultsListUI.innerHTML = '<h2>Round Scores</h2>';
    
    results.forEach((result, index) => {
        const item = document.createElement('div');
        item.className = 'result-item';
        item.innerHTML = `
            <div>
                <strong>${index + 1}. ${result.nickname}</strong>
                ${result.isHost ? ' 👑' : ''}
            </div>
            <div style="font-size: 24px; font-weight: bold; color: #667eea;">
                ${result.score} pts
            </div>
        `;
        resultsListUI.appendChild(item);
    });
    
    // عرض النقاط التراكمية
    if (totalResults.length > 0 && totalScoresDiv && totalScoresList) {
        totalScoresDiv.style.display = 'block';
        totalScoresList.innerHTML = '';
        
        totalResults.forEach((result, index) => {
            const item = document.createElement('div');
            item.className = 'result-item';
            item.style.background = index === 0 ? '#fff3cd' : '#f8f9fa';
            item.innerHTML = `
                <div>
                    <strong>${index + 1}. ${result.nickname}</strong>
                    ${result.isHost ? ' 👑' : ''}
                </div>
                <div style="font-size: 24px; font-weight: bold; color: #28a745;">
                    ${result.totalScore} pts
                </div>
            `;
            totalScoresList.appendChild(item);
        });
    }
}

// ============================================
// أزرار التنقل
// ============================================
function setupNavigationButtons() {
    // نسخ كود الغرفة
    const copyBtn = document.getElementById('copy-room-code-btn');
    if (copyBtn) {
        copyBtn.addEventListener('click', copyRoomCode);
    }
    
    const backToLobbyBtn = document.getElementById('back-to-lobby-btn');
    if (backToLobbyBtn) {
        backToLobbyBtn.addEventListener('click', () => {
            if (currentRoomCode && isHost) {
                const roomRef = ref(db, `rooms/${currentRoomCode}`);
                update(roomRef, {
                    gameState: 'lobby',
                    roundStarted: false,
                    stopClicked: false,
                    stopClickedBy: null,
                    targetLetter: ''
                }).then(() => {
                    showScreen('waiting-room');
                    const submissionsRef = ref(db, `rooms/${currentRoomCode}/submissions`);
                    const scoresRef = ref(db, `rooms/${currentRoomCode}/scores`);
                    remove(submissionsRef).catch(() => {});
                    remove(scoresRef).catch(() => {});
                });
            }
        });
    }

    const nextRoundBtn = document.getElementById('next-round-btn');
    if (nextRoundBtn) {
        nextRoundBtn.addEventListener('click', async () => {
            if (currentRoomCode && isHost) {
                try {
                    const roomRef = ref(db, `rooms/${currentRoomCode}`);
                    const roomSnapshot = await get(roomRef);
                    const room = roomSnapshot.val();
                    
                    // Check if all rounds are completed
                    if (room.currentRound && room.totalRounds && room.currentRound >= room.totalRounds) {
                        showToast('🏆 All rounds completed! Game finished!', 'success');
                        resetToLobby();
                        return;
                    }
                    
                    showScreen('waiting-room');
                    const submissionsRef = ref(db, `rooms/${currentRoomCode}/submissions`);
                    const scoresRef = ref(db, `rooms/${currentRoomCode}/scores`);
                    remove(submissionsRef).catch(() => {});
                    remove(scoresRef).catch(() => {});
                    
                    const targetLetterInput = document.getElementById('target-letter-input');
                    const currentLetterDisplay = document.getElementById('current-letter-display');
                    const startRoundBtn = document.getElementById('start-round-btn');
                    
                    if (targetLetterInput) targetLetterInput.value = '';
                    if (currentLetterDisplay) currentLetterDisplay.textContent = '';
                    if (startRoundBtn) startRoundBtn.disabled = true;
                } catch (error) {
                    console.error('Error moving to next round:', error);
                    showError('Failed to move to next round');
                }
            }
        });
    }
}

function resetToLobby() {
    stopTimer();
    if (roomListener) {
        roomListener();
        roomListener = null;
    }
    if (playersListener) {
        playersListener();
        playersListener = null;
    }
    
    currentRoomCode = null;
    myNickname = "";
    isHost = false;
    myPlayerId = null;
    totalScores = {};
    
    showScreen('lobby-screen');
    const createNickname = document.getElementById('create-nickname');
    const joinCode = document.getElementById('join-code');
    const joinNickname = document.getElementById('join-nickname');
    
    if (createNickname) createNickname.value = '';
    if (joinCode) joinCode.value = '';
    if (joinNickname) joinNickname.value = '';
}

// ============================================
// تهيئة كل شيء
// ============================================
async function init() {
    console.log('Initializing game...');
    
    // اختبار اتصال Firebase أولاً
    const firebaseConnected = await testFirebaseConnection();
    
    if (firebaseConnected) {
        console.log('✅ Firebase is ready!');
    } else {
        console.warn('⚠️ Firebase connection issue - game may not work properly');
    }
    
    setupRoundsSelector();
    setupCreateRoom();
    setupJoinRoom();
    setupLetterWheel();
    setupForceStart();
    setupStartRound();
    setupAnswerInputs();
    setupBusComplete();
    setupNavigationButtons();
    console.log('Game initialized!');
}

// تشغيل التهيئة
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}

// تنظيف عند إغلاق الصفحة
window.addEventListener('beforeunload', () => {
    stopTimer();
    if (roomListener) {
        roomListener();
    }
    if (playersListener) {
        playersListener();
    }
    
    if (currentRoomCode && myPlayerId) {
        const playerRef = ref(db, `rooms/${currentRoomCode}/players/${myPlayerId}`);
        remove(playerRef).catch(() => {});
    }
});