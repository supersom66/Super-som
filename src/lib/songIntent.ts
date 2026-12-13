export interface DetectedSongIntent {
  isSongRequest: boolean;
  mood: string;
  topic: string;
}

const NON_GENERATION_PREFIXES =
  /^(what is|what are|who wrote|who sang|explain|history of|meaning of|translate|summarize|list \d+|top \d+)/i;

const SONG_NOUN_REGEX =
  /\b(song|songs|track|tracks|gaana|gana|ganaa|geet|ghazal|rap|anthem|lullaby|ballad|nazm|qawwali|remix|music video|song video|lyrical video|gana video|gaana video|sandara|tappa|kafi|doha|cancion|canción|chanson|lied|canzone|musica|música|pesnya|sarki|şarkı|lagu|bai hat|bài hát)\b|گانا|گیت|غزل|نغمہ|ترانہ|سندره|ٹپہ|کافی|गीत|गाना|ग़ज़ल|গান|সংগীত|பாடல்|పాట|गाणे|ગીત|أغنية|اغنية|أنشودة|انشودة|ترانه|آهنگ|песня|трек|歌|曲|노래|음악|เพลง/i;

const CREATION_VERB_REGEX =
  /\b(make|create|generate|compose|write|sing|produce|build|banou|banao|bana|bna|bnado|banado|bana do|bna do|likho|likh do|likh|sunao|suna|gaa|gao|chala|play me|give me|buat|buatkan|bikin|tulis|nyanyi|taeyang|hazirla|yap|bestele|cree|crée|écris|ecris|crea|escribe|canta|schreib|mach|komponiere|scrivi|cria|faz|sochini|napishi|sdelai)\b|بناؤ|بنا|بنا دو|لکھو|سناؤ|گاؤ|تخلیق|جوڑ|بنائو|جوڑو|बनाओ|बना|बना दो|लिखो|सुनाओ|गाओ|اكتب|اصنع|أنشئ|غني|اعمل|بساز|بنویس|بخوان|تولید|сделай|напиши|сочини|спой|作|書|歌|만들|써|불러|แต่ง|ทำ|ร้อง/i;

const DIRECT_SONG_STYLE_PHRASE =
  /\b(ka song|ki song|wala song|wali song|pe song|par song|da song|di song|te song|about .* song|for .* song|song about|song for|song on|sad song|happy song|love song|romantic song|heartbreak song|birthday song|friendship song|party song|chill song|rap song|devotional song|in (urdu|hindi|english|arabic|punjabi|pashto|sindhi|balochi|saraiki|bengali|tamil|telugu|marathi|gujarati|persian|turkish|french|spanish|german|italian|portuguese|russian|chinese|japanese|korean|indonesian|malay|thai|vietnamese))\b/i;

export function detectSongIntent(rawText: string): DetectedSongIntent {
  const text = rawText.trim();
  if (!text || text.length > 500) {
    return { isSongRequest: false, mood: 'Emotional', topic: '' };
  }

  if (NON_GENERATION_PREFIXES.test(text) && !CREATION_VERB_REGEX.test(text)) {
    return { isSongRequest: false, mood: 'Emotional', topic: '' };
  }

  const hasSongNoun = SONG_NOUN_REGEX.test(text);
  const hasCreationVerb = CREATION_VERB_REGEX.test(text);
  const hasDirectSongPhrase = DIRECT_SONG_STYLE_PHRASE.test(text);

  const isSongRequest =
    (hasSongNoun && (hasCreationVerb || hasDirectSongPhrase)) ||
    /\b(music track|generate track|make a track|song video)\b/i.test(text);

  if (!isSongRequest) {
    return { isSongRequest: false, mood: 'Emotional', topic: '' };
  }

  const lower = text.toLowerCase();
  let mood = 'Emotional';
  if (/\b(sad|udaas|dukh|dukhi|rona|dard|heartbreak|broken|cry|alone|bewafa|judai|gham|dil toota|adhoora)\b|اداس|دکھ|غم/.test(lower)) {
    mood = 'Sad';
  } else if (/\b(happy|khush|khushi|joy|party|dance|celebrate|birthday|fun|upbeat|mast|nach)\b|خوش|خوشی/.test(lower)) {
    mood = 'Happy';
  } else if (/\b(love|romantic|pyar|pyaar|ishq|mohabbat|mohabat|dil|crush|shaadi|wedding)\b|پیار|محبت|عشق/.test(lower)) {
    mood = 'Love';
  } else if (/\b(rap|hip hop|hip-hop|swag|diss|trap|beat|gangster|hustle)\b/.test(lower)) {
    mood = 'Hip-Hop';
  } else if (/\b(sufi|spiritual|dua|peace|calm|relax|sleep|lofi|lo-fi|chill|rain|barish)\b/.test(lower)) {
    mood = 'Chill';
  } else if (/\b(motivational|inspire|gym|workout|victory|hero|energetic|epic)\b/.test(lower)) {
    mood = 'Motivational';
  }

  return {
    isSongRequest: true,
    mood,
    topic: text,
  };
}
