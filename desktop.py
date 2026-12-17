import threading
import tkinter as tk
import webview
from app import app

def avvia_flask():
  app.run(port=5000, use_reloader=False)

if __name__ == "__main__":
  # Calcola automaticamente l'angolo in basso a destra dello schermo
  root = tk.Tk()
  screen_w = root.winfo_screenwidth()
  screen_h = root.winfo_screenheight()
  root.destroy()

  win_w, win_h = 440, 620
  pos_x = screen_w - win_w - 20
  pos_y = screen_h - win_h - 60

  # Avvia Flask in background
  threading.Thread(target=avvia_flask, daemon=True).start()

  # Crea la finestra compatta in basso a destra, sempre in primo piano
  webview.create_window(
      "AI Assistant",
      "http://127.0.0.1:5000",
      width=win_w,
      height=win_h,
      x=pos_x,
      y=pos_y,
      on_top=True,
  )
  webview.start()
