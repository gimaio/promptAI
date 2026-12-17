document.addEventListener('DOMContentLoaded', () => {
    const chat = document.getElementById('chat');
    const form = document.getElementById('form');
    const input = document.getElementById('input');
    const btn = document.getElementById('btn');
    const micBtn = document.getElementById('mic-btn');
    const micStatus = document.getElementById('mic-status');
    const voceAttiva = document.getElementById('voce-attiva');
    const agentMode = document.getElementById('agent-mode');
    const listaMemoria = document.getElementById('lista-memoria');
    const memCount = document.getElementById('mem-count');

    // Elementi Immagine
    const imgBtn = document.getElementById('img-btn');
    const fileInput = document.getElementById('file-input');
    const previewContainer = document.getElementById('image-preview-container');
    const previewImg = document.getElementById('image-preview');
    const removeImgBtn = document.getElementById('remove-img-btn');

    let immagineCorrenteBase64 = null; // Stringa Base64 pura (senza prefisso data:image/...)
    let immagineCorrenteDataUrl = null;

    // --- 0. GESTIONE IMMAGINI (UPLOAD + PASTE + RESIZE PER CPU) ---
    function elaboraFileImmagine(file) {
        if (!file || !file.type.startsWith('image/')) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                // Ridimensiona a max 1024px per velocizzare l'inferenza su CPU
                const MAX_SIZE = 1024;
                let w = img.width;
                let h = img.height;
                if (w > MAX_SIZE || h > MAX_SIZE) {
                    if (w > h) { h = Math.round((h * MAX_SIZE) / w); w = MAX_SIZE; }
                    else { w = Math.round((w * MAX_SIZE) / h); h = MAX_SIZE; }
                }

                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, w, h);

                immagineCorrenteDataUrl = canvas.toDataURL('image/jpeg', 0.85);
                immagineCorrenteBase64 = immagineCorrenteDataUrl.split(',')[1];

                previewImg.src = immagineCorrenteDataUrl;
                previewContainer.classList.remove('hidden');
                input.focus();
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    }

    function rimuoviImmagine() {
        immagineCorrenteBase64 = null;
        immagineCorrenteDataUrl = null;
        fileInput.value = '';
        previewImg.src = '';
        previewContainer.classList.add('hidden');
    }

    imgBtn.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => elaboraFileImmagine(e.target.files[0]));
    removeImgBtn.addEventListener('click', rimuoviImmagine);

    // Permette di incollare screenshot direttamente con Ctrl+V
    document.addEventListener('paste', (e) => {
        const items = e.clipboardData?.items;
        if (!items) return;
        for (const item of items) {
            if (item.type.startsWith('image/')) {
                elaboraFileImmagine(item.getAsFile());
                break;
            }
        }
    });

    // --- 1. MICROFONO ---
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.lang = 'it-IT';

        recognition.onstart = () => {
            micBtn.classList.add('ascolto');
            micStatus.textContent = 'IN ASCOLTO...';
            micStatus.classList.add('active');
            window.speechSynthesis.cancel();
        };

        recognition.onresult = (e) => {
            input.value = e.results[0][0].transcript;
            form.dispatchEvent(new Event('submit'));
        };

        recognition.onerror = (e) => { micStatus.textContent = `ERRORE: ${e.error}`; };
        recognition.onend = () => {
            micBtn.classList.remove('ascolto');
            setTimeout(() => {
                micStatus.textContent = 'PRONTO';
                micStatus.classList.remove('active');
            }, 1500);
        };

        micBtn.addEventListener('click', () => { try { recognition.start(); } catch (_) {} });
    } else {
        micBtn.disabled = true;
        micStatus.textContent = 'MIC NON SUPPORTATO';
    }

    // --- 2. SINTESI VOCALE ---
    function leggiTesto(testo) {
        if (!voceAttiva.checked || !('speechSynthesis' in window)) return;
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(testo.replace(/[*#_`]/g, ''));
        u.lang = 'it-IT';
        window.speechSynthesis.speak(u);
    }

    // --- 3. MEMORIA PERMANENTE ---
    async function aggiornaMemoria() {
        try {
            const res = await fetch('/memoria');
            const fatti = await res.json();
            memCount.textContent = `${fatti.length} fatti`;

            if (fatti.length === 0) {
                listaMemoria.innerHTML = '<li class="vuoto">Nessun dettaglio salvato.</li>';
                return;
            }

            listaMemoria.innerHTML = '';
            fatti.forEach((fatto, index) => {
                const li = document.createElement('li');
                const span = document.createElement('span');
                span.textContent = fatto;

                const delBtn = document.createElement('button');
                delBtn.className = 'del-btn';
                delBtn.textContent = '✕';
                delBtn.onclick = async () => {
                    await fetch(`/memoria/${index}`, { method: 'DELETE' });
                    aggiornaMemoria();
                };

                li.append(span, delBtn);
                listaMemoria.appendChild(li);
            });
        } catch (err) {
            console.error('Errore memoria:', err);
        }
    }

    // --- 4. INVIO MESSAGGIO + IMMAGINE ---
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const testo = input.value.trim();
        if (!testo && !immagineCorrenteBase64) return;

        const userDiv = document.createElement('div');
        userDiv.className = 'msg user';
        userDiv.textContent = `Tu: ${testo || '[Immagine allegata]'}`;

        if (immagineCorrenteDataUrl) {
            const imgEl = document.createElement('img');
            imgEl.src = immagineCorrenteDataUrl;
            imgEl.className = 'chat-img';
            userDiv.appendChild(imgEl);
        }
        chat.appendChild(userDiv);

        const payload = {
            messaggio: testo,
            immagini: immagineCorrenteBase64 ? [immagineCorrenteBase64] : []
        };

        input.value = '';
        rimuoviImmagine();
        btn.disabled = true;
        if (typeof PlasmaMatrix !== 'undefined') PlasmaMatrix.eccita('encoding', 1.0);

        const aiDiv = document.createElement('div');
        aiDiv.className = 'msg ai';
        aiDiv.innerHTML = '<strong>AI:</strong> ';
        chat.appendChild(aiDiv);

        const startTime = performance.now();
        let tokenCount = 0;

        // Sceglie se usare la chat normale (o vision) oppure l'Agente con i Tools
        const endpoint = (agentMode && agentMode.checked) ? '/agent' : '/chat';

        try {
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });


            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let rispostaCompleta = '';

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const chunk = decoder.decode(value);
                rispostaCompleta += chunk;
                aiDiv.innerHTML += chunk;
                chat.scrollTop = chat.scrollHeight;

                tokenCount++;
                const elapsedSec = (performance.now() - startTime) / 1000;
                const tps = (tokenCount / elapsedSec).toFixed(1);
                if (typeof Telemetry !== 'undefined') Telemetry.aggiornaTPS(tps);
                if (typeof PlasmaMatrix !== 'undefined') PlasmaMatrix.eccita('generating', 0.7);
            }

            leggiTesto(rispostaCompleta);
        } catch (err) {
            aiDiv.innerHTML += '<br><span style="color:#ef4444;">[Errore durante l\'analisi]</span>';
        } finally {
            if (typeof PlasmaMatrix !== 'undefined') PlasmaMatrix.spegni();
            btn.disabled = false;
            input.focus();
            setTimeout(aggiornaMemoria, 3000);
            setTimeout(aggiornaMemoria, 7000);
        }
    });

    aggiornaMemoria();
});
