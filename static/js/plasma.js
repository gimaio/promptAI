const PlasmaMatrix = (() => {
    const canvas = document.getElementById('neural-canvas');
    const ctx = canvas.getContext('2d');
    const stateBadge = document.getElementById('llm-state');

    let width, height;
    const COLS = 12;
    const ROWS = 7;
    const nodes = [];
    let energyLevel = 0.15;
    let time = 0;

    function resize() {
        width = canvas.width = canvas.offsetWidth;
        height = canvas.height = canvas.offsetHeight;
    }
    window.addEventListener('resize', resize);
    resize();

    // Crea i nodi della matrice
    for (let c = 0; c < COLS; c++) {
        for (let r = 0; r < ROWS; r++) {
            nodes.push({
                c,
                r,
                phaseOffset: Math.random() * Math.PI * 2,
                excitation: 0,
                baseRadius: 3
            });
        }
    }

    function eccita(fase, intensita = 1.0) {
        energyLevel = Math.min(1.0, energyLevel + intensita * 0.4);

        if (fase === 'encoding') {
            stateBadge.textContent = 'ENCODING INPUT...';
            stateBadge.classList.add('active');
        } else if (fase === 'generating') {
            stateBadge.textContent = 'GENERATING TOKENS';
            stateBadge.classList.add('active');
        }

        nodes.forEach(n => {
            if (fase === 'encoding' && n.c < 4 && Math.random() > 0.35) {
                n.excitation = 1.0;
            } else if (fase === 'generating' && Math.random() > 0.65) {
                n.excitation = 0.8 + Math.random() * 0.2;
            }
        });
    }

    function spegni() {
        stateBadge.textContent = 'IDLE / PLASMA';
        stateBadge.classList.remove('active');
    }

    function render() {
        time += 0.03;
        energyLevel = Math.max(0.15, energyLevel * 0.96);

        ctx.fillStyle = 'rgba(7, 10, 18, 0.28)';
        ctx.fillRect(0, 0, width, height);

        const padX = 35, padY = 28;
        const stepX = (width - padX * 2) / (COLS - 1);
        const stepY = (height - padY * 2) / (ROWS - 1);

        const coords = nodes.map(n => {
            n.excitation *= 0.92;
            const wave = Math.sin(time * (1 + energyLevel * 2) + n.c * 0.6 + n.phaseOffset);
            const driftX = Math.cos(time + n.r) * (3 + energyLevel * 5);
            const driftY = wave * (4 + energyLevel * 6);
            return {
                ...n,
                x: padX + n.c * stepX + driftX,
                y: padY + n.r * stepY + driftY
            };
        });

        // Sinapsi tra layer adiacenti
        ctx.lineWidth = 1;
        for (let i = 0; i < coords.length; i++) {
            const a = coords[i];
            for (let j = i + 1; j < coords.length; j++) {
                const b = coords[j];
                if (b.c === a.c + 1 && Math.abs(b.r - a.r) <= 1) {
                    const synActivity = (a.excitation + b.excitation) * 0.5;
                    if (synActivity > 0.15 || Math.random() > 0.85) {
                        ctx.beginPath();
                        ctx.moveTo(a.x, a.y);
                        ctx.lineTo(b.x, b.y);
                        const alpha = 0.06 + synActivity * 0.65;
                        ctx.strokeStyle = synActivity > 0.35
                            ? `rgba(192, 132, 252, ${alpha})`
                            : `rgba(56, 189, 248, ${alpha})`;
                        ctx.stroke();
                    }
                }
            }
        }

        // Neuroni
        coords.forEach(n => {
            const glow = n.excitation;
            const radius = n.baseRadius + glow * 4.5 + Math.sin(time * 2 + n.phaseOffset) * 0.8;

            ctx.beginPath();
            ctx.arc(n.x, n.y, Math.max(1.5, radius), 0, Math.PI * 2);

            if (glow > 0.25) {
                ctx.fillStyle = `rgba(244, 114, 182, ${0.4 + glow * 0.6})`;
                ctx.shadowBlur = 15 * glow;
                ctx.shadowColor = '#d946ef';
            } else {
                ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
                ctx.shadowBlur = 0;
            }
            ctx.fill();
        });
        ctx.shadowBlur = 0;

        requestAnimationFrame(render);
    }

    render();

    return { eccita, spegni };
})();
