import type { Language } from './languages'

// The same feature label appears in the search title and on the map link.
export const mapCopy: Record<Language, [map: string, read: string, compare: string]> = {
  en: ['Interactive map', 'Read the history', 'Related events'],
  zh: ['可互动历史地图', '阅读历史背景', '相关事件'],
  ja: ['インタラクティブ地図', '歴史を詳しく読む', '関連する出来事'],
  ko: ['인터랙티브 지도', '역사 자세히 보기', '관련 사건'],
  fr: ['Carte interactive', 'Lire le récit', 'Événements liés'],
  de: ['Interaktive Karte', 'Hintergründe lesen', 'Verbundene Ereignisse'],
  es: ['Mapa interactivo', 'Leer la historia', 'Acontecimientos relacionados'],
  pt: ['Mapa interativo', 'Ler a história', 'Eventos relacionados'],
  it: ['Mappa interattiva', 'Leggi la storia', 'Eventi collegati'],
  ru: ['Интерактивная карта', 'Читать об истории', 'Связанные события'],
  id: ['Peta interaktif', 'Baca sejarahnya', 'Peristiwa terkait'],
}
