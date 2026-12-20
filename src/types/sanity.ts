export type SanityImage = {
  asset?: { _ref?: string; url?: string };
  alt?: string;
};

export type NewsItem = {
  _id: string;
  headline: string;
  slug?: { current?: string };
  summary?: string;
  category?: string;
  authorName?: string;
  coverImage?: SanityImage;
  coverAlt?: string;
  publishedAt?: string;
};

export type HomepageSection = {
  sectionKey: string;
  label?: string;
  visible?: boolean;
};

export type OrganizationMember = {
  _id: string;
  fullName: string;
  position: string;
  organizationUnit?: string;
  reportsToId?: string;
  chartX?: number;
  chartY?: number;
  showInChart?: boolean;
  photo?: SanityImage;
  photoAlt?: string;
  shortBio?: string;
  order?: number;
  isActive?: boolean;
};

export type VillageFigure = {
  _id: string;
  fullName: string;
  slug?: { current?: string };
  roleTitle?: string;
  category?: string;
  photo?: SanityImage;
  photoAlt?: string;
  shortBio?: string;
  isFeatured?: boolean;
  order?: number;
};

export type HomepageContent = {
  settings?: {
    siteName?: string;
    officialName?: string;
    tagline?: string;
    logo?: SanityImage;
    favicon?: SanityImage;
    address?: string;
    phone?: string;
    email?: string;
    officeHours?: string;
    whatsapp?: string;
    instagram?: string;
    facebook?: string;
    youtube?: string;
    tiktok?: string;
    footerDescription?: string;
    copyrightText?: string;
    mapEmbedUrl?: string;
  };
  homePage?: {
    pageTitle?: string;
    introText?: string;
    sections?: HomepageSection[];
  };
  hero?: {
    eyebrow?: string;
    headline?: string;
    subheadline?: string;
    backgroundImage?: SanityImage;
    backgroundAlt?: string;
    overlayOpacity?: number;
    backgroundPosition?: string;
    primaryButtonLabel?: string;
    primaryButtonUrl?: string;
    secondaryButtonLabel?: string;
    secondaryButtonUrl?: string;
  };
  profile?: {
    title?: string;
    shortDescription?: string;
    coverImage?: SanityImage;
    coverAlt?: string;
  };
  services?: Array<{
    _id: string;
    title: string;
    shortDescription?: string;
    iconName?: string;
    externalUrl?: string;
  }>;
  statistics?: Array<{
    _id: string;
    label: string;
    value?: number;
    displayValue?: string;
    unit?: string;
    source?: string;
    asOfDate?: string;
  }>;
  members?: OrganizationMember[];
  figures?: VillageFigure[];
  news?: NewsItem[];
  announcements?: Array<{
    _id: string;
    title: string;
    slug?: { current?: string };
    summary?: string;
    publishedAt?: string;
    priority?: string;
  }>;
  activities?: Array<{
    _id: string;
    title: string;
    slug?: { current?: string };
    category?: string;
    startAt?: string;
    location?: string;
    status?: string;
  }>;
  documents?: Array<{
    _id: string;
    title: string;
    documentNumber?: string;
    category?: string;
    description?: string;
    file?: { asset?: { url?: string } };
    issuedAt?: string;
  }>;
  gallery?: Array<{
    _id: string;
    title: string;
    description?: string;
    mediaType?: string;
    image?: SanityImage;
    videoUrl?: string;
    alt?: string;
    credit?: string;
    takenAt?: string;
    category?: string;
  }>;
  cta?: {
    eyebrow?: string;
    headline?: string;
    description?: string;
    backgroundImage?: SanityImage;
    buttonLabel?: string;
    buttonUrl?: string;
  };
};
