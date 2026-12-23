import React, { useMemo, useRef, useState } from 'react';
import html2canvas from 'html2canvas';
import {
  Camera,
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  RefreshCw,
  RotateCcw,
  UtensilsCrossed,
  AlertCircle,
  Eye,
  Phone,
  Calendar,
  Clock,
  FileText,
  Sparkles,
  Plus,
  X,
  Type,
} from 'lucide-react';

interface CallGeminiOptions {
  prompt: string;
  systemInstruction?: string;
  imageDataUrl?: string | null;
}

interface MenuDuMarcheStudioProps {
  callGeminiText: (opts: CallGeminiOptions) => Promise<string>;
  handleCopy: (text: string, id: string) => void;
  copiedId: string | null;
  showToast: (msg: string) => void;
}

interface MenuFormState {
  titre: string;
  date: string;
  mention: string;
  horaire: string;
  titreFormules: string;
  lignes: string[];
  telephone: string;
  piedPage: string;
  noteLigne1: string;
  noteLigne2: string;
  afficherEtoile: boolean;
  afficherFilet: boolean;
  entree1: string;
  entree2: string;
  plat1: string;
  plat2: string;
  dessert1: string;
  dessert2: string;
  introLegende: string;
  archOpacity: number;
}

const DEFAULT_FORM_STATE: MenuFormState = {
  titre: 'Menu du Marché',
  date: 'Jeudi 3 décembre',
  mention: 'exceptionnellement fermé vendredi 4 . 12',
  horaire: 'à MIDI',
  titreFormules: 'Formules Menu Déjeuner',
  lignes: [
    'entrée, plat, dessert  à 28,50€',
    'entrée, plat ou plat, dessert à 24€',
    'le plat à 18,50€',
  ],
  telephone: '03.88.82.17.00',
  piedPage: 'Réservation par téléphone au 03.88.82.17.00',
  noteLigne1: "le menu est susceptible d'évoluer",
  noteLigne2: 'Tous nos produits sont fait maison',
  afficherEtoile: true,
  afficherFilet: true,
  entree1: 'Salade de saison : endives, noix et roquefort',
  entree2:
    "Royale de champignons et foie gras, noisette, pickles d'oignon rouge",
  plat1: 'Mignon de cochon rôti, légumes de saison',
  plat2:
    'Velouté de carotte, carpaccio de saumon légèrement fumé, mariné à la passion et huile de colza',
  dessert1: 'Crumble aux pommes parfumé à la cannelle, glace vanille',
  dessert2: "L'assiette de 3 fromages",
  introLegende: 'Fait maison, avec des produits frais et de saison 🌿',
  archOpacity: 74,
};

const AI_QUICK_EXAMPLES = [
  {
    label: 'Menu du Marché',
    text: 'Menu du Marché jeudi 3 décembre à midi (exceptionnellement fermé vendredi 4.12). 3 plats 28,50€, 2 plats 24€, plat seul 18,50€. Entrée : salade endives noix roquefort ou royale de champignons et foie gras. Plat : mignon de cochon rôti ou carpaccio de saumon. Dessert : crumble aux pommes ou assiette de fromages.',
  },
  {
    label: 'Soirée spéciale',
    text: 'Soirée Accords Mets & Vins autour du Riesling de Scherwiller samedi 18 janvier à 19h30. Menu dégustation en 4 temps à 68€, accord 4 verres à 26€. Places limitées, réservation conseillée.',
  },
  {
    label: 'Fêtes à emporter',
    text: 'Nos Produits de Fêtes à emporter : Foie gras de canard maison 250g à 37,50€ et 500g à 60€, Saumon fumé maison au bois de hêtre 350g à 32€ et 500g à 40€. Commande avant le 12 décembre.',
  },
];

function drawRoundedArchPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  bottomRadius: number
) {
  const topRadius = w / 2;
  ctx.beginPath();
  ctx.moveTo(x + bottomRadius, y + h);
  ctx.lineTo(x + w - bottomRadius, y + h);
  ctx.quadraticCurveTo(x + w, y + h, x + w, y + h - bottomRadius);
  ctx.lineTo(x + w, y + topRadius);
  ctx.arc(x + topRadius, y + topRadius, topRadius, 0, Math.PI, true);
  ctx.lineTo(x, y + h - bottomRadius);
  ctx.quadraticCurveTo(x, y + h, x + bottomRadius, y + h);
  ctx.closePath();
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  color: string
) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/);
  if (words.length === 0 || (words.length === 1 && words[0] === '')) return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

async function renderFallbackCanvasPng(
  form: MenuFormState,
  backgroundImage: string | null
): Promise<string> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Impossible de créer le contexte graphique.');
  }

  // Warm ambient fallback background
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#6e4722');
  bgGrad.addColorStop(0.5, '#3d2c1e');
  bgGrad.addColorStop(1, '#1f2937');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(
    W * 0.5,
    H * 0.28,
    40,
    W * 0.5,
    H * 0.35,
    W * 0.7
  );
  glow.addColorStop(0, 'rgba(255, 224, 178, 0.28)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  if (backgroundImage) {
    await new Promise<void>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const imgRatio = img.width / img.height;
        const canvasRatio = W / H;
        let sx = 0;
        let sy = 0;
        let sw = img.width;
        let sh = img.height;
        if (imgRatio > canvasRatio) {
          sw = img.height * canvasRatio;
          sx = (img.width - sw) / 2;
        } else {
          sh = img.width / canvasRatio;
          sy = (img.height - sh) / 2;
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
        resolve();
      };
      img.onerror = () => resolve();
      img.src = backgroundImage;
    });
  }

  // Semi-transparent navy arch
  const archX = 62;
  const archY = 34;
  const archW = W - archX * 2;
  const archH = H - 104;
  drawRoundedArchPath(ctx, archX, archY, archW, archH, 16);
  ctx.fillStyle = `rgba(21, 47, 82, ${(form.archOpacity / 100).toFixed(2)})`;
  ctx.fill();

  const fontStack = "'Helvetica Neue', Arial, sans-serif";
  const textMaxW = archW - 108;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Title
  ctx.fillStyle = '#FFFFFF';
  const titleText = form.titre.trim() || 'Menu du Marché';
  const titleSize = titleText.length > 22 ? 56 : 70;
  ctx.font = `400 ${titleSize}px ${fontStack}`;
  let y = 165;
  for (const line of wrapCanvasText(ctx, titleText, textMaxW - 80)) {
    ctx.fillText(line, W / 2, y);
    y += titleSize * 1.15;
  }

  // Date
  y = Math.max(y + 90, 345);
  if (form.date.trim()) {
    ctx.font = `400 52px ${fontStack}`;
    for (const line of wrapCanvasText(ctx, form.date, textMaxW)) {
      ctx.fillText(line, W / 2, y);
      y += 62;
    }
  }

  // Mention
  if (form.mention.trim()) {
    ctx.font = `300 31px ${fontStack}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    y += 4;
    for (const line of wrapCanvasText(ctx, form.mention, textMaxW)) {
      ctx.fillText(line, W / 2, y);
      y += 40;
    }
  }

  // Horaire
  if (form.horaire.trim()) {
    ctx.font = `400 44px ${fontStack}`;
    ctx.fillStyle = '#FFFFFF';
    y += 18;
    for (const line of wrapCanvasText(ctx, form.horaire, textMaxW)) {
      ctx.fillText(line, W / 2, y);
      y += 52;
    }
  }

  // Optional gold star
  if (form.afficherEtoile) {
    y += 42;
    drawFourPointStar(ctx, W / 2, y, 32, 7.5, '#E0B84C');
    y += 64;
  } else {
    y += 48;
  }

  // Dynamic offer lines
  const activeLines = form.lignes.map((l) => l.trim()).filter(Boolean);
  const lineCount = activeLines.length + (form.titreFormules.trim() ? 1 : 0);
  const bodySize = lineCount >= 6 ? 34 : lineCount === 5 ? 39 : 44;
  const lineGap = lineCount >= 6 ? 48 : lineCount === 5 ? 60 : 72;

  ctx.fillStyle = '#FFFFFF';
  if (form.titreFormules.trim()) {
    ctx.font = `400 ${Math.min(bodySize + 6, 50)}px ${fontStack}`;
    for (const line of wrapCanvasText(ctx, form.titreFormules, textMaxW)) {
      ctx.fillText(line, W / 2, y);
      y += bodySize + 16;
    }
    y += 20;
  }

  ctx.font = `400 ${bodySize}px ${fontStack}`;
  for (const rawLine of activeLines) {
    const wrapped = wrapCanvasText(ctx, rawLine, textMaxW);
    for (const subLine of wrapped) {
      if (y > 965) break;
      ctx.fillText(subLine, W / 2, y);
      y += wrapped.length > 1 ? bodySize * 1.24 : lineGap;
    }
    if (wrapped.length > 1) {
      y += 14;
    }
  }

  // Footer note block anchored cleanly near bottom of arch
  const bottomLineY = 1205;
  const ruleY = 1118;
  let ny = ruleY - 40;
  ctx.font = `300 28px ${fontStack}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  if (form.noteLigne2.trim()) {
    ctx.fillText(form.noteLigne2, W / 2, ny);
    ny -= 38;
  }
  if (form.noteLigne1.trim()) {
    ctx.fillText(form.noteLigne1, W / 2, ny);
  }

  // Gold divider rule
  if (form.afficherFilet) {
    ctx.beginPath();
    ctx.moveTo(W / 2 - 230, ruleY);
    ctx.lineTo(W / 2 + 230, ruleY);
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Footer text
  const footerText =
    form.piedPage.trim() ||
    (form.telephone.trim()
      ? `Réservation par téléphone au ${form.telephone.trim()}`
      : '');
  if (footerText) {
    ctx.font = `400 36px ${fontStack}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(footerText, W / 2, bottomLineY);
  }

  return canvas.toDataURL('image/png');
}

function buildGeneratedCaption(form: MenuFormState): string {
  const sections: string[] = [];
  const titre = form.titre.trim() || 'Auberge Ramstein';
  const datePart = form.date.trim() ? ` – ${form.date.trim()}` : '';

  sections.push(`🍽️ ${titre}${datePart} 🍽️`);

  const introLines: string[] = [];
  if (form.mention.trim()) {
    const cleanMention = form.mention.trim();
    introLines.push(
      cleanMention.charAt(0).toUpperCase() + cleanMention.slice(1) + '.'
    );
  }
  if (form.introLegende.trim()) {
    introLines.push(form.introLegende.trim());
  }
  if (introLines.length > 0) {
    sections.push(introLines.join('\n'));
  }

  const entrees = [form.entree1.trim(), form.entree2.trim()].filter(Boolean);
  if (entrees.length > 0) {
    sections.push(
      `Entrées\n${entrees.map((e, i) => `${i === 0 ? '🥗' : '✨'} ${e}`).join('\nOU\n')}`
    );
  }

  const plats = [form.plat1.trim(), form.plat2.trim()].filter(Boolean);
  if (plats.length > 0) {
    sections.push(
      `Plats\n${plats.map((p, i) => `${i === 0 ? '🍽️' : '👨‍🍳'} ${p}`).join('\nOU\n')}`
    );
  }

  const desserts = [form.dessert1.trim(), form.dessert2.trim()].filter(Boolean);
  if (desserts.length > 0) {
    sections.push(
      `Desserts\n${desserts.map((d, i) => `${i === 0 ? '🍰' : '🧀'} ${d}`).join('\nOU\n')}`
    );
  }

  const activeLines = form.lignes.map((l) => l.trim()).filter(Boolean);
  if (activeLines.length > 0) {
    const heading = form.titreFormules.trim() || 'Formules & Tarifs';
    sections.push(`${heading}\n${activeLines.map((l) => `• ${l}`).join('\n')}`);
  }

  const footerLines = [
    '📍 Auberge Ramstein — 1 rue du Riesling, Scherwiller',
    form.date.trim() || form.horaire.trim()
      ? `📅 ${form.date.trim()}${form.horaire.trim() ? ` – ${form.horaire.trim()}` : ''}`
      : '',
    `📞 Réservez au ${form.telephone.trim() || '03.88.82.17.00'}`,
    '💻 www.hotelramstein.fr',
  ].filter(Boolean);
  sections.push(footerLines.join('\n'));

  sections.push(
    '#AubergeRamstein #Scherwiller #MenuDuMarche #ProduitsFrais #DeSaison #FaitMaison #RestaurantAlsace #RoutedesVins'
  );

  return sections.join('\n\n');
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();

  try {
    const direct = JSON.parse(cleaned);
    if (direct && typeof direct === 'object' && !Array.isArray(direct)) {
      return direct as Record<string, unknown>;
    }
  } catch {
    // Try extracting the outermost JSON object braces
  }

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      const sliced = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      if (sliced && typeof sliced === 'object' && !Array.isArray(sliced)) {
        return sliced as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }
  return null;
}

export function MenuDuMarcheStudio({
  callGeminiText,
  handleCopy,
  copiedId,
  showToast,
}: MenuDuMarcheStudioProps) {
  const [form, setForm] = useState<MenuFormState>(DEFAULT_FORM_STATE);
  const [backgroundImage, setBackgroundImage] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [customCaption, setCustomCaption] = useState<string | null>(null);

  // AI suggestion state
  const [aiBrief, setAiBrief] = useState('');
  const [usePhotoInAi, setUsePhotoInAi] = useState(true);
  const [isSuggesting, setIsSuggesting] = useState(false);
  const [aiError, setAiError] = useState('');

  const previewRef = useRef<HTMLDivElement | null>(null);

  const autoCaption = useMemo(() => buildGeneratedCaption(form), [form]);
  const displayedCaption = customCaption !== null ? customCaption : autoCaption;

  const updateField = <K extends keyof MenuFormState>(
    key: K,
    value: MenuFormState[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const updateLine = (index: number, value: string) => {
    setForm((prev) => {
      const next = [...prev.lignes];
      next[index] = value;
      return { ...prev, lignes: next };
    });
  };

  const addLine = () => {
    setForm((prev) => ({
      ...prev,
      lignes: [...prev.lignes, ''],
    }));
  };

  const removeLine = (index: number) => {
    setForm((prev) => ({
      ...prev,
      lignes: prev.lignes.filter((_, i) => i !== index),
    }));
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setExportError(
        'Veuillez sélectionner un fichier image valide (JPG, PNG, WebP).'
      );
      return;
    }
    setExportError('');
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        setBackgroundImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAiSuggest = async () => {
    if (!aiBrief.trim() && !(usePhotoInAi && backgroundImage)) {
      setAiError(
        'Décrivez brièvement votre annonce ou importez une photo pour obtenir une suggestion.'
      );
      return;
    }

    setIsSuggesting(true);
    setAiError('');

    const systemInstruction = `Tu es l'assistant éditorial et graphique de l'Auberge Ramstein à Scherwiller (Alsace, 1 rue du Riesling, tél. 03.88.82.17.00, www.hotelramstein.fr).
Ton rôle : transformer un texte libre (ou une photo) en propositions courtes, élégantes et prêtes à afficher sur un visuel Instagram/Facebook 4:5 (arche bleu nuit) ET pour la légende associée.

Réponds UNIQUEMENT avec un objet JSON valide (sans texte avant ni après, sans balises markdown) respectant exactement ces clés :
{
  "titre": "Titre court du visuel (ex: Menu du Marché, Suggestion du Chef, Soirée Accords Mets & Vins, Produits de Fêtes)",
  "date": "Date ou période concise (ex: Jeudi 3 décembre)",
  "mention": "Mention complémentaire brève ou chaîne vide (ex: exceptionnellement fermé vendredi 4 . 12)",
  "horaire": "Horaire ou service court (ex: à MIDI, dès 19h30, midi et soir)",
  "titreFormules": "Sous-titre des offres/tarifs (ex: Formules Menu Déjeuner, À la carte, Tarifs à emporter)",
  "lignes": ["3 à 5 lignes très courtes et lisibles pour tenir sur le visuel"],
  "noteLigne1": "Courte note facultative (ex: le menu est susceptible d'évoluer)",
  "noteLigne2": "Courte note qualité (ex: Tous nos produits sont fait maison)",
  "piedPage": "Phrase de bas de visuel (ex: Réservation par téléphone au 03.88.82.17.00)",
  "introLegende": "1 à 2 phrases chaleureuses pour la légende Instagram/Facebook",
  "entree1": "Entrée 1 si mentionnée, sinon chaîne vide",
  "entree2": "Entrée 2 si mentionnée, sinon chaîne vide",
  "plat1": "Plat 1 si mentionné, sinon chaîne vide",
  "plat2": "Plat 2 si mentionné, sinon chaîne vide",
  "dessert1": "Dessert 1 si mentionné, sinon chaîne vide",
  "dessert2": "Dessert 2 si mentionné, sinon chaîne vide",
  "legendeComplete": "Légende Instagram/Facebook complète et prête à publier avec emojis, coordonnées de l'Auberge Ramstein à Scherwiller et hashtags locaux"
}`;

    const prompt = `Brief de l'équipe :
${aiBrief.trim() || "(Aucun texte fourni — propose une communication gourmande inspirée de la photo jointe pour l'Auberge Ramstein.)"}

Téléphone actuel : ${form.telephone || '03.88.82.17.00'}`;

    try {
      const rawResponse = await callGeminiText({
        prompt,
        systemInstruction,
        imageDataUrl: usePhotoInAi ? backgroundImage : null,
      });

      const parsed = extractJsonObject(rawResponse);
      if (!parsed) {
        throw new Error(
          "La réponse de l'IA n'a pas pu être lue correctement. Essayez de reformuler votre demande."
        );
      }

      const str = (key: string, fallback: string) =>
        typeof parsed[key] === 'string' ? (parsed[key] as string) : fallback;

      setForm((prev) => {
        const nextLignes = Array.isArray(parsed.lignes)
          ? parsed.lignes
              .filter((l): l is string => typeof l === 'string' && l.trim().length > 0)
              .slice(0, 7)
          : prev.lignes;

        return {
          ...prev,
          titre: str('titre', prev.titre),
          date: str('date', prev.date),
          mention: str('mention', prev.mention),
          horaire: str('horaire', prev.horaire),
          titreFormules: str('titreFormules', prev.titreFormules),
          lignes: nextLignes.length > 0 ? nextLignes : prev.lignes,
          noteLigne1: str('noteLigne1', prev.noteLigne1),
          noteLigne2: str('noteLigne2', prev.noteLigne2),
          piedPage: str('piedPage', prev.piedPage),
          introLegende: str('introLegende', prev.introLegende),
          entree1: str('entree1', prev.entree1),
          entree2: str('entree2', prev.entree2),
          plat1: str('plat1', prev.plat1),
          plat2: str('plat2', prev.plat2),
          dessert1: str('dessert1', prev.dessert1),
          dessert2: str('dessert2', prev.dessert2),
        };
      });

      if (
        typeof parsed.legendeComplete === 'string' &&
        parsed.legendeComplete.trim()
      ) {
        setCustomCaption(parsed.legendeComplete.trim());
      } else {
        setCustomCaption(null);
      }

      showToast("Contenu du visuel suggéré par l'IA !");
    } catch (err: unknown) {
      setAiError(
        err instanceof Error
          ? err.message
          : "Impossible de contacter l'IA pour le moment."
      );
    } finally {
      setIsSuggesting(false);
    }
  };

  const triggerDownload = (dataUrl: string) => {
    const slugSource = `${form.titre} ${form.date}`.trim();
    const safeSlug = slugSource
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60);
    const link = document.createElement('a');
    link.download = `${safeSlug || 'auberge-ramstein'}.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadPng = async () => {
    setIsExporting(true);
    setExportError('');
    try {
      let dataUrl: string | null = null;

      if (previewRef.current) {
        try {
          const canvas = await html2canvas(previewRef.current, {
            useCORS: true,
            allowTaint: false,
            scale: 2.5,
            backgroundColor: '#1f2937',
            logging: false,
          });
          dataUrl = canvas.toDataURL('image/png');
        } catch (html2CanvasErr) {
          console.warn(
            'html2canvas fallback triggered (e.g. CSS color parsing or CORS):',
            html2CanvasErr
          );
        }
      }

      if (!dataUrl) {
        dataUrl = await renderFallbackCanvasPng(form, backgroundImage);
      }

      triggerDownload(dataUrl);
      showToast('Image PNG 4:5 téléchargée !');
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Impossible d'exporter le visuel PNG pour le moment.";
      setExportError(msg);
    } finally {
      setIsExporting(false);
    }
  };

  const handleResetDefaults = () => {
    setForm(DEFAULT_FORM_STATE);
    setCustomCaption(null);
    setAiError('');
    showToast('Champs réinitialisés sur le modèle Auberge Ramstein.');
  };

  const activePreviewLines = form.lignes.filter((l) => l.trim().length > 0);
  const compactMode =
    activePreviewLines.length + (form.titreFormules.trim() ? 1 : 0) >= 5;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left Column: AI Brief + Editable Controls */}
      <div className="lg:col-span-6 space-y-6">
        {/* AI Suggestion Card */}
        <div className="bg-stone-950 p-6 rounded-2xl border border-amber-700/40 shadow-md space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-serif font-bold text-amber-200 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" /> Assistant IA —
                Rédiger le contenu du visuel
              </h3>
              <p className="text-xs text-stone-400 mt-1">
                Saisissez vos infos en texte libre : l&apos;IA propose un titre,
                des lignes courtes pour l&apos;image et la légende complète.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {AI_QUICK_EXAMPLES.map((example) => (
              <button
                key={example.label}
                type="button"
                onClick={() => setAiBrief(example.text)}
                className="text-[11px] px-2.5 py-1 rounded-full bg-stone-900 hover:bg-amber-950/50 text-stone-300 hover:text-amber-300 border border-stone-800 hover:border-amber-700/50 transition-colors"
              >
                Exemple : {example.label}
              </button>
            ))}
          </div>

          <textarea
            rows={4}
            value={aiBrief}
            onChange={(e) => setAiBrief(e.target.value)}
            placeholder="Ex: Suggestion du Chef ce week-end (vendredi soir et samedi midi). Filet de sandre au Riesling à 26€, menu 3 plats 39€. Pensez à réserver au 03.88.82.17.00..."
            className="w-full bg-stone-900 border border-stone-800 rounded-xl p-3 text-xs text-stone-200 placeholder-stone-600 focus:outline-none focus:border-amber-500 leading-relaxed"
          />

          {backgroundImage && (
            <label className="flex items-center gap-2 text-xs text-stone-400 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={usePhotoInAi}
                onChange={(e) => setUsePhotoInAi(e.target.checked)}
                className="accent-amber-500 rounded"
              />
              <span>Prendre aussi en compte la photo importée</span>
            </label>
          )}

          {aiError && (
            <div className="bg-red-950/40 border border-red-800/50 rounded-xl p-3 flex items-start gap-2 text-xs text-red-200">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{aiError}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleAiSuggest}
            disabled={isSuggesting}
            className="w-full py-3 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white font-medium rounded-xl text-xs shadow-lg shadow-amber-900/30 flex items-center justify-center gap-2 transition-all disabled:opacity-50"
          >
            {isSuggesting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Génération des suggestions en cours...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Suggérer le contenu avec l&apos;IA</span>
              </>
            )}
          </button>
        </div>

        {/* Background Photo Upload */}
        <div className="bg-stone-950 p-6 rounded-2xl border border-stone-800 shadow-md space-y-4">
          <div className="flex items-center justify-between gap-2">
            <label className="text-sm font-medium text-stone-200 flex items-center gap-2">
              <Camera className="w-4 h-4 text-amber-500" /> Photo de fond (salle
              ou plat)
            </label>
            <button
              type="button"
              onClick={handleResetDefaults}
              className="text-[11px] text-stone-400 hover:text-amber-300 inline-flex items-center gap-1 transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Réinitialiser le modèle</span>
            </button>
          </div>

          <div className="relative group border-2 border-dashed border-stone-800 hover:border-amber-600/50 rounded-xl p-4 transition-all duration-300 text-center bg-stone-900/50">
            {backgroundImage ? (
              <div className="relative rounded-lg overflow-hidden">
                <img
                  src={backgroundImage}
                  alt="Fond visuel"
                  className="w-full h-44 object-cover rounded-lg"
                />
                <div className="absolute top-2 right-2 flex gap-2">
                  <label className="cursor-pointer bg-stone-950/85 hover:bg-stone-900 text-stone-200 px-3 py-1 rounded-full text-xs border border-stone-700">
                    Remplacer
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setBackgroundImage(null)}
                    className="bg-stone-950/85 hover:bg-red-950/90 text-stone-300 hover:text-red-200 px-3 py-1 rounded-full text-xs border border-stone-700"
                  >
                    Retirer
                  </button>
                </div>
              </div>
            ) : (
              <label className="cursor-pointer flex flex-col items-center justify-center py-6">
                <div className="w-12 h-12 rounded-full bg-amber-950/40 text-amber-500 flex items-center justify-center mb-2.5 group-hover:scale-105 transition-transform">
                  <ImageIcon className="w-6 h-6" />
                </div>
                <p className="text-sm font-medium text-stone-200">
                  Cliquez pour importer une photo
                </p>
                <p className="text-xs text-stone-500 mt-1">
                  Photo de la salle dressée ou d&apos;une assiette (JPG, PNG,
                  WebP)
                </p>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
            )}
          </div>

          {/* Arch opacity slider & visual toggles */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-3">
              <span className="text-xs text-stone-400">
                Opacité de l&apos;arche
              </span>
              <input
                type="range"
                min={50}
                max={92}
                value={form.archOpacity}
                onChange={(e) =>
                  updateField('archOpacity', Number(e.target.value))
                }
                className="w-24 accent-amber-500"
              />
              <span className="text-xs font-mono text-amber-400 w-8 text-right">
                {form.archOpacity}%
              </span>
            </div>

            <div className="flex items-center gap-4 text-xs text-stone-400">
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.afficherEtoile}
                  onChange={(e) =>
                    updateField('afficherEtoile', e.target.checked)
                  }
                  className="accent-amber-500"
                />
                <span>Étoile dorée</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.afficherFilet}
                  onChange={(e) =>
                    updateField('afficherFilet', e.target.checked)
                  }
                  className="accent-amber-500"
                />
                <span>Filet doré</span>
              </label>
            </div>
          </div>
        </div>

        {/* Flexible Visual Text Fields */}
        <div className="bg-stone-950 p-6 rounded-2xl border border-stone-800 shadow-md space-y-4">
          <h3 className="text-sm font-serif font-bold text-stone-200 flex items-center gap-2">
            <Type className="w-4 h-4 text-amber-500" /> Textes affichés sur le
            visuel (100 % libres)
          </h3>

          <div>
            <label className="block text-xs font-medium text-amber-400 mb-1.5">
              Titre principal du visuel
            </label>
            <input
              type="text"
              value={form.titre}
              onChange={(e) => updateField('titre', e.target.value)}
              placeholder="Ex: Menu du Marché, Suggestion du Chef, Soirée Vins..."
              className="w-full bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-sm text-stone-100 focus:outline-none focus:border-amber-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-xs font-medium text-stone-400 mb-1.5 flex items-center gap-1">
                <Calendar className="w-3 h-3 text-amber-500" /> Date / période
              </label>
              <input
                type="text"
                value={form.date}
                onChange={(e) => updateField('date', e.target.value)}
                placeholder="Ex: Jeudi 3 décembre"
                className="w-full bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-200 focus:outline-none focus:border-amber-600"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-stone-400 mb-1.5 flex items-center gap-1">
                <Clock className="w-3 h-3 text-amber-500" /> Horaire / service
              </label>
              <input
                type="text"
                value={form.horaire}
                onChange={(e) => updateField('horaire', e.target.value)}
                placeholder="Ex: à MIDI"
                className="w-full bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-200 focus:outline-none focus:border-amber-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-400 mb-1.5">
              Mention complémentaire (fermeture, précision...)
            </label>
            <input
              type="text"
              value={form.mention}
              onChange={(e) => updateField('mention', e.target.value)}
              placeholder="Ex: exceptionnellement fermé vendredi 4 . 12"
              className="w-full bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-200 focus:outline-none focus:border-amber-600"
            />
          </div>

          {/* Flexible offer / content lines */}
          <div className="pt-1 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-amber-400">
                Sous-titre &amp; lignes de contenu / tarifs
              </label>
              <button
                type="button"
                onClick={addLine}
                className="text-[11px] px-2.5 py-1 rounded-lg bg-stone-900 hover:bg-stone-800 text-amber-400 border border-stone-700 inline-flex items-center gap-1 transition-colors"
              >
                <Plus className="w-3 h-3" />
                <span>Ajouter une ligne</span>
              </button>
            </div>

            <input
              type="text"
              value={form.titreFormules}
              onChange={(e) => updateField('titreFormules', e.target.value)}
              placeholder="Sous-titre (ex: Formules Menu Déjeuner — laisser vide si inutile)"
              className="w-full bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-200 font-medium focus:outline-none focus:border-amber-600"
            />

            <div className="space-y-2">
              {form.lignes.map((ligne, index) => (
                <div key={index} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={ligne}
                    onChange={(e) => updateLine(index, e.target.value)}
                    placeholder={`Ligne ${index + 1} (ex: entrée, plat, dessert à 28,50€)`}
                    className="flex-1 bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-200 focus:outline-none focus:border-amber-600"
                  />
                  {form.lignes.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeLine(index)}
                      title="Supprimer cette ligne"
                      className="p-2 rounded-xl bg-stone-900 hover:bg-red-950/60 text-stone-400 hover:text-red-300 border border-stone-800 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-stone-500 mb-1">
                Note pied de carte (ligne 1)
              </label>
              <input
                type="text"
                value={form.noteLigne1}
                onChange={(e) => updateField('noteLigne1', e.target.value)}
                className="w-full bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-300 focus:outline-none focus:border-amber-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-500 mb-1">
                Note pied de carte (ligne 2)
              </label>
              <input
                type="text"
                value={form.noteLigne2}
                onChange={(e) => updateField('noteLigne2', e.target.value)}
                className="w-full bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-300 focus:outline-none focus:border-amber-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5">
              <label className="text-xs font-medium text-stone-400 mb-1.5 flex items-center gap-1">
                <Phone className="w-3 h-3 text-amber-500" /> Téléphone
              </label>
              <input
                type="text"
                value={form.telephone}
                onChange={(e) => {
                  const tel = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    telephone: tel,
                    piedPage: prev.piedPage.includes(prev.telephone)
                      ? prev.piedPage.replace(prev.telephone, tel)
                      : prev.piedPage,
                  }));
                }}
                placeholder="03.88.82.17.00"
                className="w-full bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-200 focus:outline-none focus:border-amber-600"
              />
            </div>
            <div className="sm:col-span-7">
              <label className="block text-xs font-medium text-stone-400 mb-1.5">
                Texte de bas de visuel
              </label>
              <input
                type="text"
                value={form.piedPage}
                onChange={(e) => updateField('piedPage', e.target.value)}
                placeholder="Réservation par téléphone au 03.88.82.17.00"
                className="w-full bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-200 focus:outline-none focus:border-amber-600"
              />
            </div>
          </div>
        </div>

        {/* Plats pour la légende */}
        <div className="bg-stone-950 p-6 rounded-2xl border border-stone-800 shadow-md space-y-4">
          <h3 className="text-sm font-serif font-bold text-stone-200 flex items-center gap-2">
            <UtensilsCrossed className="w-4 h-4 text-amber-500" /> Détails des
            plats (pour la légende)
          </h3>

          <div>
            <label className="block text-xs font-medium text-stone-400 mb-1.5">
              Phrase d&apos;accroche
            </label>
            <input
              type="text"
              value={form.introLegende}
              onChange={(e) => updateField('introLegende', e.target.value)}
              placeholder="Fait maison, avec des produits frais et de saison"
              className="w-full bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-200 focus:outline-none focus:border-amber-600"
            />
          </div>

          <div className="space-y-2.5">
            <span className="block text-xs font-semibold text-amber-400">
              Entrées
            </span>
            <input
              type="text"
              value={form.entree1}
              onChange={(e) => updateField('entree1', e.target.value)}
              placeholder="Entrée 1"
              className="w-full bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-200 focus:outline-none focus:border-amber-600"
            />
            <input
              type="text"
              value={form.entree2}
              onChange={(e) => updateField('entree2', e.target.value)}
              placeholder="Entrée 2 (optionnelle)"
              className="w-full bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-300 placeholder-stone-600 focus:outline-none focus:border-amber-600"
            />
          </div>

          <div className="space-y-2.5">
            <span className="block text-xs font-semibold text-amber-400">
              Plats
            </span>
            <input
              type="text"
              value={form.plat1}
              onChange={(e) => updateField('plat1', e.target.value)}
              placeholder="Plat 1"
              className="w-full bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-200 focus:outline-none focus:border-amber-600"
            />
            <input
              type="text"
              value={form.plat2}
              onChange={(e) => updateField('plat2', e.target.value)}
              placeholder="Plat 2 (optionnel)"
              className="w-full bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-300 placeholder-stone-600 focus:outline-none focus:border-amber-600"
            />
          </div>

          <div className="space-y-2.5">
            <span className="block text-xs font-semibold text-amber-400">
              Desserts
            </span>
            <input
              type="text"
              value={form.dessert1}
              onChange={(e) => updateField('dessert1', e.target.value)}
              placeholder="Dessert 1"
              className="w-full bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-200 focus:outline-none focus:border-amber-600"
            />
            <input
              type="text"
              value={form.dessert2}
              onChange={(e) => updateField('dessert2', e.target.value)}
              placeholder="Dessert 2 (optionnel)"
              className="w-full bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-300 placeholder-stone-600 focus:outline-none focus:border-amber-600"
            />
          </div>
        </div>
      </div>

      {/* Right Column: Live 4:5 Preview + Caption */}
      <div className="lg:col-span-6 space-y-6 lg:sticky lg:top-6">
        <div className="bg-stone-950 p-6 rounded-2xl border border-stone-800 shadow-md space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-stone-800">
            <span className="text-sm font-serif font-bold text-stone-200 flex items-center gap-2">
              <Eye className="w-4 h-4 text-amber-500" /> Aperçu visuel 4:5
            </span>
            <span className="text-[11px] font-mono bg-stone-900 text-amber-400 px-2.5 py-1 rounded-md border border-stone-800">
              1080 × 1350 px
            </span>
          </div>

          {/* 4:5 Exportable Node — pure hex/rgba inline styles for html2canvas compatibility */}
          <div className="flex justify-center">
            <div
              ref={previewRef}
              style={{
                position: 'relative',
                width: '100%',
                maxWidth: '420px',
                aspectRatio: '4 / 5',
                overflow: 'hidden',
                borderRadius: '6px',
                background:
                  'linear-gradient(145deg, #6e4722 0%, #3d2c1e 50%, #1f2937 100%)',
                fontFamily: "'Helvetica Neue', Arial, sans-serif",
                color: '#FFFFFF',
                boxShadow: '0 20px 45px rgba(0, 0, 0, 0.45)',
              }}
            >
              {backgroundImage ? (
                <img
                  src={backgroundImage}
                  alt="Fond"
                  crossOrigin="anonymous"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    display: 'block',
                  }}
                />
              ) : (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background:
                      'radial-gradient(circle at 50% 25%, rgba(255, 224, 178, 0.28) 0%, rgba(110, 71, 34, 0.15) 45%, rgba(20, 26, 36, 0.65) 100%)',
                  }}
                />
              )}

              {/* Semi-transparent navy arch */}
              <div
                style={{
                  position: 'absolute',
                  top: '2.5%',
                  bottom: '5.5%',
                  left: '5.5%',
                  right: '5.5%',
                  backgroundColor: `rgba(21, 47, 82, ${(
                    form.archOpacity / 100
                  ).toFixed(2)})`,
                  borderTopLeftRadius: '999px',
                  borderTopRightRadius: '999px',
                  borderBottomLeftRadius: '6px',
                  borderBottomRightRadius: '6px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '9.5% 6.5% 6%',
                  textAlign: 'center',
                  boxSizing: 'border-box',
                }}
              >
                {/* Dynamic Main Title */}
                <div
                  style={{
                    fontSize:
                      form.titre.trim().length > 22
                        ? 'clamp(17px, 4.4vw, 22px)'
                        : 'clamp(22px, 5.5vw, 27px)',
                    fontWeight: 400,
                    lineHeight: 1.15,
                    letterSpacing: '0.01em',
                    color: '#FFFFFF',
                    maxWidth: '90%',
                  }}
                >
                  {form.titre || 'Titre du visuel'}
                </div>

                {/* Date & Notice */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '4px',
                    width: '100%',
                  }}
                >
                  {form.date.trim() && (
                    <div
                      style={{
                        fontSize: 'clamp(16px, 4vw, 20px)',
                        fontWeight: 400,
                        lineHeight: 1.2,
                        color: '#FFFFFF',
                      }}
                    >
                      {form.date}
                    </div>
                  )}
                  {form.mention.trim() && (
                    <div
                      style={{
                        fontSize: 'clamp(10px, 2.5vw, 12px)',
                        fontWeight: 300,
                        lineHeight: 1.3,
                        color: 'rgba(255, 255, 255, 0.94)',
                        maxWidth: '95%',
                      }}
                    >
                      {form.mention}
                    </div>
                  )}
                  {form.horaire.trim() && (
                    <div
                      style={{
                        fontSize: 'clamp(14px, 3.4vw, 17.5px)',
                        fontWeight: 400,
                        lineHeight: 1.2,
                        marginTop: '2px',
                        color: '#FFFFFF',
                      }}
                    >
                      {form.horaire}
                    </div>
                  )}

                  {form.afficherEtoile && (
                    <div style={{ marginTop: '6px' }}>
                      <svg
                        width="24"
                        height="24"
                        viewBox="0 0 32 32"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                        aria-hidden="true"
                      >
                        <path
                          d="M16 1L19.4 12.6L31 16L19.4 19.4L16 31L12.6 19.4L1 16L12.6 12.6L16 1Z"
                          fill="#E0B84C"
                        />
                      </svg>
                    </div>
                  )}
                </div>

                {/* Flexible Content / Offers Block */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: compactMode ? '9px' : '13px',
                    width: '100%',
                  }}
                >
                  {form.titreFormules.trim() && (
                    <div
                      style={{
                        fontSize: compactMode
                          ? 'clamp(14px, 3.6vw, 18px)'
                          : 'clamp(16px, 4vw, 19.5px)',
                        fontWeight: 400,
                        lineHeight: 1.2,
                        color: '#FFFFFF',
                      }}
                    >
                      {form.titreFormules}
                    </div>
                  )}
                  {activePreviewLines.map((line, i) => (
                    <div
                      key={i}
                      style={{
                        fontSize: compactMode
                          ? 'clamp(12px, 3vw, 14.5px)'
                          : 'clamp(13.5px, 3.4vw, 17px)',
                        fontWeight: 400,
                        lineHeight: 1.25,
                        color: '#FFFFFF',
                        maxWidth: '96%',
                      }}
                    >
                      {line}
                    </div>
                  ))}
                </div>

                {/* Notes + Optional Gold Divider Rule */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '6px',
                    width: '100%',
                  }}
                >
                  {(form.noteLigne1.trim() || form.noteLigne2.trim()) && (
                    <div
                      style={{
                        fontSize: 'clamp(9px, 2.2vw, 11px)',
                        fontWeight: 300,
                        lineHeight: 1.38,
                        color: 'rgba(255, 255, 255, 0.92)',
                      }}
                    >
                      {form.noteLigne1 && <div>{form.noteLigne1}</div>}
                      {form.noteLigne2 && <div>{form.noteLigne2}</div>}
                    </div>
                  )}
                  {form.afficherFilet && (
                    <div
                      style={{
                        width: '56%',
                        height: '1.5px',
                        backgroundColor: '#D4AF37',
                        marginTop: '3px',
                      }}
                    />
                  )}
                </div>

                {/* Editable Footer Line */}
                {(form.piedPage.trim() || form.telephone.trim()) && (
                  <div
                    style={{
                      fontSize: 'clamp(11.5px, 2.9vw, 14.5px)',
                      fontWeight: 400,
                      lineHeight: 1.22,
                      color: '#FFFFFF',
                      maxWidth: '96%',
                    }}
                  >
                    {form.piedPage.trim() ||
                      `Réservation par téléphone au ${form.telephone}`}
                  </div>
                )}
              </div>
            </div>
          </div>

          {exportError && (
            <div className="bg-red-950/40 border border-red-800/50 rounded-xl p-3 flex items-start gap-2 text-xs text-red-200">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{exportError}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={isExporting}
            className="w-full py-3.5 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white font-medium rounded-xl shadow-lg shadow-amber-900/30 flex items-center justify-center gap-2 text-sm transition-all disabled:opacity-50"
          >
            {isExporting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Génération du PNG en cours...</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>Télécharger l&apos;image PNG</span>
              </>
            )}
          </button>
        </div>

        {/* Auto-generated or AI-suggested Caption Card */}
        <div className="bg-stone-950 p-6 rounded-2xl border border-stone-800 shadow-md space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-800">
            <span className="text-sm font-serif font-bold text-stone-200 flex items-center gap-2">
              <FileText className="w-4 h-4 text-amber-500" /> Légende Instagram
              / Facebook
            </span>
            {customCaption !== null && (
              <button
                type="button"
                onClick={() => setCustomCaption(null)}
                className="text-[11px] text-stone-400 hover:text-amber-300 inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Resynchroniser</span>
              </button>
            )}
          </div>

          <textarea
            rows={12}
            value={displayedCaption}
            onChange={(e) => setCustomCaption(e.target.value)}
            className="w-full bg-stone-900 border border-stone-800 rounded-xl p-3.5 text-xs text-stone-200 leading-relaxed focus:outline-none focus:border-amber-600 font-sans"
          />

          <button
            type="button"
            onClick={() => handleCopy(displayedCaption, 'menu-marche-caption')}
            className="w-full py-3 bg-stone-900 hover:bg-stone-800 text-stone-200 border border-stone-700 rounded-xl font-medium text-xs flex items-center justify-center gap-2 transition-all"
          >
            {copiedId === 'menu-marche-caption' ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" />
                <span className="text-emerald-300">Légende copiée !</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-amber-400" />
                <span>Copier la légende</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
