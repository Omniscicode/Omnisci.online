export interface Message {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatSession {
  id: string;
  title: string;
  time: number;
  msgs: Message[];
}

export interface ImageSession {
  id: string;
  title: string;
  src: string;
  time: number;
}

export interface InfographicSession {
  id: string;
  title: string;
  html: string;
  time: number;
}

export interface CodeSession {
  id: string;
  title: string;
  lang: string;
  type: string;
  code: string;
  time: number;
}

export interface TranslationSession {
  id: string;
  text: string;
  fromLang: string;
  toLang: string;
  result: string;
  time: number;
}

export interface VideoSession {
  id: string;
  title: string;
  mode: "I2V" | "V2I";
  prompt: string;
  src?: string;       // For generated video or resulting base image
  frames?: string[];  // For V2I extracted frames
  time: number;
}

export interface BuilderSession {
  id: string;
  title: string;
  mode: "Claude Tool" | "Google App";
  prompt: string;
  resultHtml: string;
  time: number;
}

export interface CurrencyConfig {
  code: string;
  symbol: string;
  rate: number;
}

export interface PlanConfig {
  name: string;
  sInr: number;
  mInr: number;
  yInr: number;
  tok: number;
  lim: string;
  dur: number;
  feats: string[];
  pop?: boolean;
}

export interface LanguageConfig {
  code: string;
  flag: string;
  name: string;
}

export interface ScreenshotTextLayer {
  id: string;
  englishText: string;
  translatedText?: string;
  x: number; // percentage (0-100)
  y: number; // percentage (0-100)
  width: number; // percentage (0-100) of box cover
  height: number; // percentage (0-100) of box cover
  fontSize: number; // px equivalent on standard scale
  bgColor: string; // cover up brush color, e.g. hex
  textColor: string; // text hex
  fontWeight: "normal" | "bold" | "extrabold";
  fontFamily: "Sans-Serif" | "Serif" | "Monospace" | "Display";
  placement: "top-left" | "top-right" | "bottom-ribbon" | "center" | "custom";
}

export interface ScreenshotCard {
  id: string;
  name: string;
  uploadedImageSrc: string | null;
  mockPresetId: string;
  textLayers: ScreenshotTextLayer[];
}

export interface StoryboardPanel {
  id: string;
  imageSrc: string | null;
  prompt: string;
  zoom: number; // percent (e.g. 100)
  panX: number; // offset in px
  panY: number; // offset in px
  bubbleText: string;
  bubbleType: "none" | "speech" | "thought" | "banner";
  bubbleX: number; // percentage (0-100)
  bubbleY: number; // percentage (0-100)
}

