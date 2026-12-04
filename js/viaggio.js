// La prima traversata usa le scoperte del taccuino, anche quelle già salvate.
const TAPPE = [
  { title: 'Parla con Tonino', hint: 'Cerca il pescatore seduto vicino al molo, con la rete sulle ginocchia.', target: 'tonino' },
  { title: 'Traccia la rotta', hint: 'Tonino ti ha avvertito della Secca. Apri la carta dal suo dialogo e scegli come raggiungere la grotta.', target: 'tonino' },
  { title: 'Prendi il mare', hint: 'La barca di Marco è legata al molo. La riconosci dalla piccola lampara spenta a prua.', target: 'barca' },
  { title: 'Esamina i segni azzurri', hint: 'Entra nella grotta e cerca sulla parete le incisioni illuminate.', target: 's-rune' },
  { title: 'Cerca la fessura', hint: 'Prosegui nel tunnel. Dove arriva un filo d’aria, il passaggio si stringe e sbuca nella caverna di sale.', target: 'fessura' },
  { title: 'Raggiungi le quattro pietre', hint: 'Attraversa il lago verso l’isolotto. Scegli la pietra che vuoi prendere.', target: 'pietra' },
  { title: 'Attraversa l’arco di luce', hint: 'Dall’acqua è emerso un arco. Avvicinati e attraversalo per vedere cosa c’è oltre.', target: 'arco' },
];
const LUMINOS = ['spiaggia', 'ponte', 'giardini', 'arena', 'belvedere'];
const FINALE = { title: 'Sei arrivato a Luminos', hint: 'Dalla spiaggia di sale, segui il ponte di luce verso i Giardini Sospesi.' };

export function tappaViaggio(data) {
  const luoghi = data.luoghi || {}, segreti = data.segreti || {}, distintivi = data.distintivi || {};
  if (distintivi.pietra && LUMINOS.some(id => luoghi[id])) return { index: TAPPE.length, done: true, ...FINALE };
  const index = distintivi.pietra ? 6 : luoghi.lago ? 5 : segreti['rune-grotta'] ? 4 : luoghi.grotta ? 3 : distintivi.rotta ? 2 : data.viaggio?.tonino ? 1 : 0;
  return { index, done: false, ...TAPPE[index] };
}
