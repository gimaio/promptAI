from datetime import datetime
from pathlib import Path
import subprocess
import psutil
import webbrowser


def ottieni_ora_e_sistema() -> str:
  """Usa questa funzione per sapere che ore sono, la data di oggi, e l'uso di CPU e RAM."""
  ora = datetime.now().strftime("%d/%m/%Y %H:%M:%S")
  cpu = psutil.cpu_percent()
  ram = psutil.virtual_memory().percent
  return f"Data e ora esatta: {ora} | CPU: {cpu}% | RAM: {ram}%"

def apri_sito_web(url: str) -> str:
  """Apre un sito web o un URL nel browser predefinito (es.

  'https://ansa.it' o 'google.com').
  """
  try:
    if not url.startswith(("http://", "https://")):
      url = "https://" + url
    webbrowser.open_new(url)
    return f"Ho aperto con successo {url} nel browser."
  except Exception as e:
    return f"Errore nell'apertura del browser: {e}"


def lista_file_cartella(percorso: str = ".") -> str:
  """Elenca i file in una cartella.

  Usa sempre '.' per la cartella corrente del progetto, oppure '~/Desktop' o
  '~/Documents'. Non usare '/' a meno che non venga chiesta esplicitamente la
  root del sistema.
  """
  try:
    p = Path(percorso).expanduser().resolve()
    if not p.exists():
      return f"Errore: il percorso '{percorso}' non esiste."
    elementi = [f.name for f in p.iterdir()]
    return (
        f"File nella cartella {p}:"
        f" {', '.join(elementi) if elementi else 'cartella vuota'}"
    )
  except Exception as e:
    return f"Errore lettura cartella: {e}"


def scrivi_file(nome_file: str, contenuto: str) -> str:
  """Crea o sovrascrive un file di testo con il contenuto indicato."""
  try:
    p = Path(nome_file).expanduser()
    p.write_text(contenuto, encoding="utf-8")
    return f"File '{p.resolve()}' salvato con successo."
  except Exception as e:
    return f"Errore scrittura file: {e}"


def esegui_comando_sicuro(comando: str) -> str:
  """Esegue un comando bash di sistema di sola lettura (es.

  df -h, uname -a, whoami). Non usare per l'ora o per elencare file.
  """
  comandi_permessi = ("ls", "uptime", "df", "uname", "whoami", "pwd", "date")
  if not comando.strip().startswith(comandi_permessi):
    return f"Errore: comando non autorizzato. Permessi: {comandi_permessi}"
  try:
    risultato = subprocess.check_output(
        comando, shell=True, text=True, timeout=5
    )
    return risultato.strip()
  except Exception as e:
    return f"Errore esecuzione: {e}"


STRUMENTI_DISPONIBILI = {
    "ottieni_ora_e_sistema": ottieni_ora_e_sistema,
    "lista_file_cartella": lista_file_cartella,
    "scrivi_file": scrivi_file,
    "esegui_comando_sicuro": esegui_comando_sicuro,
    "apri_sito_web": apri_sito_web,
}
