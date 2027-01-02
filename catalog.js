/* Sophia: l'unico elenco di pedine e colori. Vale per il gioco e per la stanza online.
   Aggiungere in fondo: il numero di ogni voce viaggia in rete (il server ne accetta 32 colori e 64 pedine). */
window.SOPHIA_CATALOG = {
  colors: ['#06b6d4', '#ec4899', '#f59e0b', '#10b981', '#8b5cf6', '#f97316', '#ef4444', '#a16207', '#111827', '#f8fafc', '#2563eb', '#6b7280', '#84cc16'],
  colorNames: ['azzurro', 'rosa', 'giallo', 'verde', 'viola', 'arancione', 'rosso', 'marrone', 'nero', 'bianco', 'blu', 'grigio', 'lime'],
  tokenNames: ['Cilindro', 'Auto', 'Speedster', 'Triplano', 'Ditale', 'Razzo', 'Mago', 'Berlina', 'Moto', 'Volpe', 'Cavaliere', 'Regina', 'Soldato', 'Faraone', 'Incantatrice', 'Elfa', 'Sovrana', 'Paladino', 'Nano', 'Drago', 'Barbaro', 'Viverna', 'Demone', 'Anubi', 'Assassino', 'Veliero', 'Nave volante', 'Horus', 'Mummia'],
  themes: {
    classic: ['Classico', [4, 0, 3, 8, 2, 1, 25]],
    fantasy: ['Fantasy', [6, 10, 14, 15, 16, 17, 18, 19, 20, 21, 22]],
    egypt: ['Egitto', [11, 12, 13, 23, 24, 27, 28]],
  },
};
