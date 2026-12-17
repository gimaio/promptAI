document.addEventListener('DOMContentLoaded', () => {
    const startBtn = document.getElementById('start-train-btn');
    const stopBtn = document.getElementById('stop-train-btn');
    const trainBadge = document.getElementById('train-badge');
    const trainLog = document.getElementById('train-log');
    const lossVal = document.getElementById('loss-val');
    const lossCanvas = document.getElementById('loss-canvas');
    const ctx = lossCanvas.getContext('2d');

    let pollingTimer = null;

    function disegnaGraficoLoss(storico) {
        const w = lossCanvas.width = lossCanvas.offsetWidth;
        const h = lossCanvas.height = lossCanvas.offsetHeight;
        ctx.clearRect(0, 0, w, h);

        if (!storico || storico.length < 2) return;

        const maxLoss = Math.max(...storico, 2.5);
        const minLoss = 0;

        ctx.beginPath();
        ctx.strokeStyle = '#f472b6';
        ctx.lineWidth = 2;

        storico.forEach((val, idx) => {
            const x = (idx / (storico.length - 1)) * (w - 10) + 5;
            const y = h - ((val - minLoss) / (maxLoss - minLoss)) * (h - 14) - 7;
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });
        ctx.stroke();
    }

    async function controllaStato() {
        try {
            const res = await fetch('/train/status');
            const st = await res.json();

            trainLog.textContent = st.log;
            lossVal.textContent = `Loss: ${st.loss}`;
            disegnaGraficoLoss(st.storico_loss);

            if (st.attivo) {
                startBtn.disabled = true;
                stopBtn.disabled = false;
                trainBadge.textContent = `EPOCA ${st.epoca_corrente}/${st.epoche_totali}`;
                trainBadge.classList.add('active');

                // Eccita la matrice plasmatica durante il training
                if (typeof PlasmaMatrix !== 'undefined') {
                    PlasmaMatrix.eccita('generating', 0.85);
                }
            } else {
                startBtn.disabled = false;
                stopBtn.disabled = true;
                trainBadge.textContent = 'PRONTO';
                trainBadge.classList.remove('active');
                if (pollingTimer) {
                    clearInterval(pollingTimer);
                    pollingTimer = null;
                    if (typeof PlasmaMatrix !== 'undefined') PlasmaMatrix.spegni();
                }
            }
        } catch (err) {
            console.error('Errore stato training:', err);
        }
    }

    startBtn.addEventListener('click', async () => {
        const payload = {
            learning_rate: document.getElementById('lr').value,
            num_train_epochs: document.getElementById('epochs').value,
            per_device_train_batch_size: document.getElementById('batch_size').value,
            gradient_accumulation_steps: document.getElementById('grad_accum').value,
            lora_r: document.getElementById('lora_r').value,
            lora_alpha: document.getElementById('lora_alpha').value,
            lora_dropout: document.getElementById('lora_dropout').value
        };

        const res = await fetch('/train/start', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (res.ok && !pollingTimer) {
            pollingTimer = setInterval(controllaStato, 500);
        }
    });

    stopBtn.addEventListener('click', async () => {
        await fetch('/train/stop', { method: 'POST' });
        controllaStato();
    });

    controllaStato();
});
