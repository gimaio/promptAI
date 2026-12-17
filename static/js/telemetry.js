const Telemetry = (() => {
    async function aggiornaSistema() {
        try {
            const res = await fetch('/sistema');
            const d = await res.json();

            document.getElementById('cpu-val').textContent = `${d.cpu_percent}%`;
            document.getElementById('cpu-info').textContent = `${d.cpu_cores} core @ ${d.cpu_mhz}MHz`;
            document.getElementById('cpu-bar').style.width = `${d.cpu_percent}%`;

            document.getElementById('ram-val').textContent = `${d.ram_percent}%`;
            document.getElementById('ram-info').textContent = `${d.ram_usata_gb} / ${d.ram_totale_gb} GB`;
            document.getElementById('ram-bar').style.width = `${d.ram_percent}%`;

            document.getElementById('disk-val').textContent = `${d.disco_percent}%`;
            document.getElementById('disk-info').textContent = `${d.disco_libero_gb} GB liberi`;
            document.getElementById('disk-bar').style.width = `${d.disco_percent}%`;
        } catch (err) {
            console.error('Errore telemetria:', err);
        }
    }

    function aggiornaTPS(tps) {
        document.getElementById('tps-val').textContent = `${tps} tok/s`;
        document.getElementById('tps-bar').style.width = `${Math.min(100, tps * 4)}%`;
    }

    // Avvia polling ogni 1.5 secondi
    setInterval(aggiornaSistema, 1500);
    aggiornaSistema();

    return { aggiornaTPS };
})();
