import { createClient } from "@sanity/client";
import { createImageUrlBuilder } from "@sanity/image-url";
import type { HomepageContent } from "@/types/sanity";

export const sanityProjectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || "5ggdyiik";
export const sanityDataset = process.env.NEXT_PUBLIC_SANITY_DATASET || "production";

export const sanityClient = createClient({
  projectId: sanityProjectId,
  dataset: sanityDataset,
  apiVersion: "2026-11-28",
  useCdn: false,
});

const builder = createImageUrlBuilder(sanityClient);

export function sanityImage(source: unknown, width = 1200) {
  if (!source) return "";
  return builder.image(source as Parameters<typeof builder.image>[0]).width(width).auto("format").url();
}

const SITE_SETTINGS_QUERY = `*[_type == "siteSettings"] | order(_updatedAt desc)[0]{
  siteName,officialName,tagline,logo{asset->{_ref,url}},favicon{asset->{_ref,url}},
  address,phone,email,officeHours,whatsapp,instagram,facebook,youtube,tiktok,
  footerDescription,copyrightText,mapEmbedUrl
}`;

export async function getSiteSettings(): Promise<NonNullable<HomepageContent["settings"]> | null> {
  try {
    return await sanityClient.fetch(SITE_SETTINGS_QUERY);
  } catch (error) {
    console.error("Gagal mengambil pengaturan website:", error);
    return null;
  }
}

export async function getWelcomePopup() {
  try {
    return await sanityClient.fetch<{
      id: string;
      updatedAt: string;
      altText?: string;
      image?: unknown;
      mobileImage?: unknown;
      desktopImage?: unknown;
    } | null>(`*[_type == "welcomePopup" && isActive == true && defined(image.asset)][0]{
      "id": _id,
      "updatedAt": _updatedAt,
      altText,
      image{asset->{_ref,url}},
      "mobileImage": select(defined(mobileImage.asset) => mobileImage{asset->{_ref,url}}),
      "desktopImage": select(defined(desktopImage.asset) => desktopImage{asset->{_ref,url}})
    }`);
  } catch (error) {
    console.error("Gagal mengambil gambar pop-up pengumuman:", error);
    return null;
  }
}

export async function getHomepageContent(): Promise<HomepageContent | null> {
  try {
    return await sanityClient.fetch<HomepageContent>(`{
      "settings": ${SITE_SETTINGS_QUERY},
      "homePage": *[_type == "homePage"] | order(_updatedAt desc)[0]{pageTitle,introText,sections[]{sectionKey,label,visible}},
      "hero": *[_type == "heroSection" && coalesce(isVisible,true) == true] | order(_updatedAt desc)[0]{
        eyebrow,headline,subheadline,backgroundImage{asset->{_ref,url}},backgroundAlt,
        overlayOpacity,backgroundPosition,primaryButtonLabel,primaryButtonUrl,secondaryButtonLabel,secondaryButtonUrl
      },
      "gallery": *[_type == "galleryItem" && isPublished == true] | order(takenAt desc,_updatedAt desc)[0...8]{
        _id,title,description,mediaType,image{asset->{_ref,url}},videoUrl,alt,credit,takenAt,category
      },
      "profile": *[_type == "villageProfile"] | order(_updatedAt desc)[0]{
        title,shortDescription,coverImage{asset->{_ref,url}},coverAlt
      },
      "services": *[_type == "villageService" && isActive == true] | order(order asc){
        _id,title,shortDescription,iconName,externalUrl,order
      },
      "statistics": *[_type == "villageStatistic" && isVisible == true && isVerified == true] | order(order asc){
        _id,label,value,displayValue,unit,source,asOfDate
      },
      "members": *[_type == "organizationMember" && isActive == true && coalesce(showInChart,true) == true] | order(order asc,fullName asc)[0...6]{
        _id,fullName,position,organizationUnit,reportsToId,chartX,chartY,showInChart,
        photo{asset->{_ref,url}},photoAlt,shortBio,order,isActive
      },
      "figures": *[_type == "villageFigure" && status == "published" && isFeatured == true] | order(order asc,fullName asc)[0...4]{
        _id,fullName,slug,roleTitle,category,photo{asset->{_ref,url}},photoAlt,shortBio,isFeatured,order
      },
      "news": *[_type == "newsArticle" && status == "published" && publishedAt <= now()] | order(isPinned desc,publishedAt desc)[0...6]{
        _id,headline,slug,summary,category,authorName,coverImage{asset->{_ref,url}},coverAlt,publishedAt
      },
      "announcements": *[_type == "announcement" && status == "published" && publishedAt <= now()] | order(isPinned desc,publishedAt desc)[0...4]{
        _id,title,slug,summary,publishedAt,priority
      },
      "activities": *[_type == "villageActivity" && status in ["upcoming","ongoing","completed"]] | order(startAt desc)[0...4]{
        _id,title,slug,category,startAt,location,status
      },
      "documents": *[_type == "publicDocument" && isPublic == true] | order(publishedAt desc)[0...6]{
        _id,title,documentNumber,category,description,file{asset->{url}},issuedAt
      },
      "cta": *[_type == "callToAction" && coalesce(isVisible,true) == true] | order(_updatedAt desc)[0]{
        eyebrow,headline,description,backgroundImage{asset->{_ref,url}},buttonLabel,buttonUrl
      }
    }`);
  } catch (error) {
    console.error("Gagal mengambil konten Sanity:", error);
    return null;
  }
}
