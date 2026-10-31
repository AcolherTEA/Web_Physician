export type ClinicalCatalogCategory =
  | "COMORBIDITY"
  | "DEVELOPMENTAL_FEATURE"
  | "STEREOTYPY";

export type AllergyType =
  | "MEDICATION"
  | "FOOD"
  | "ENVIRONMENTAL"
  | "CONTACT"
  | "INSECT"
  | "OTHER";

export type AutismSupportLevel =
  | "LEVEL_1"
  | "LEVEL_2"
  | "LEVEL_3"
  | "UNKNOWN"
  | "NOT_INFORMED";

export const CLINICAL_CATEGORY_ORDER: ClinicalCatalogCategory[] = [
  "COMORBIDITY",
  "DEVELOPMENTAL_FEATURE",
  "STEREOTYPY",
];

export const CLINICAL_CATEGORY_LABEL: Record<ClinicalCatalogCategory, string> = {
  COMORBIDITY: "Comorbidades",
  DEVELOPMENTAL_FEATURE: "Desenvolvimento",
  STEREOTYPY: "Estereotipias",
};

export const CLINICAL_CATEGORY_HINT: Record<ClinicalCatalogCategory, string> = {
  COMORBIDITY: "Condições associadas (ansiedade, TDAH, epilepsia…)",
  DEVELOPMENTAL_FEATURE: "Aspectos do desenvolvimento da criança",
  STEREOTYPY: "Movimentos ou comportamentos repetitivos",
};

export const CLINICAL_CATEGORY_CUSTOM_LABEL: Record<ClinicalCatalogCategory, string> = {
  COMORBIDITY: "Outra comorbidade (não está na lista)",
  DEVELOPMENTAL_FEATURE: "Outra característica (não está na lista)",
  STEREOTYPY: "Outra estereotipia (não está na lista)",
};

export const ALLERGY_TYPE_LABEL: Record<AllergyType, string> = {
  MEDICATION: "Medicamento",
  FOOD: "Alimento",
  ENVIRONMENTAL: "Ambiental",
  CONTACT: "Contato",
  INSECT: "Inseto",
  OTHER: "Outro",
};

export const ALLERGY_TYPES = Object.keys(ALLERGY_TYPE_LABEL) as AllergyType[];

export const SUPPORT_LEVEL_LABEL: Record<AutismSupportLevel, string> = {
  LEVEL_1: "Nível 1 — suporte",
  LEVEL_2: "Nível 2 — suporte substancial",
  LEVEL_3: "Nível 3 — suporte muito substancial",
  UNKNOWN: "Desconhecido",
  NOT_INFORMED: "Não informado",
};

/** entityType de anexos → rótulo amigável no painel. */
const ATTACHMENT_ENTITY_TYPE_LABEL: Record<string, string> = {
  DIAGNOSIS_REPORT: "Laudo de diagnóstico",
  CLINICAL_NOTE: "Nota clínica",
  CONSULTATION: "Consulta",
  PATIENT: "Paciente",
  PATIENT_PHOTO: "Foto do paciente",
  patient_medication: "Medicamento",
  PATIENT_MEDICATION: "Medicamento",
};

const ATTACHMENT_CONTENT_TYPE_LABEL: Record<string, string> = {
  "application/pdf": "PDF",
  "image/png": "PNG",
  "image/jpeg": "JPEG",
  "image/jpg": "JPEG",
  "image/webp": "Imagem",
};

export function attachmentTypeLabel(
  entityType?: string | null,
  contentType?: string | null,
): string {
  const key = (entityType ?? "").trim();
  if (key) {
    const known = ATTACHMENT_ENTITY_TYPE_LABEL[key] ?? ATTACHMENT_ENTITY_TYPE_LABEL[key.toUpperCase()];
    if (known) return known;
  }
  const mime = (contentType ?? "").toLowerCase().trim();
  if (mime && ATTACHMENT_CONTENT_TYPE_LABEL[mime]) {
    return ATTACHMENT_CONTENT_TYPE_LABEL[mime];
  }
  if (mime.startsWith("image/")) return "Imagem";
  if (key) return key.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
  return "Anexo";
}
