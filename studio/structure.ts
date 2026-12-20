import type { StructureResolver } from "sanity/structure";
import {
  CogIcon,
  HomeIcon,
  ImageIcon,
  UsersIcon,
  BellIcon,
  CalendarIcon,
  BookIcon,
  ChartUpwardIcon,
  WrenchIcon,
  StarIcon,
} from "@sanity/icons";

export const structure: StructureResolver = (S) =>
  S.list()
    .title("Pengelola Website Sukarami")
    .items([
      S.listItem().title("Pengaturan Website").icon(CogIcon)
        .child(S.document().schemaType("siteSettings").documentId("siteSettings").title("Pengaturan Website")),
      S.listItem().title("Pop-up Selamat Datang").icon(BellIcon).child(S.documentTypeList("welcomePopup").title("Pop-up Pengumuman")),
      S.listItem().title("Beranda").icon(HomeIcon).child(
        S.list().title("Konten Beranda").items([
          S.listItem().title("Pengaturan & Urutan Beranda").child(S.document().schemaType("homePage").documentId("homePage")),
          S.listItem().title("Hero / Banner Utama").child(S.document().schemaType("heroSection").documentId("heroSection")),
          S.listItem().title("Banner Ajakan").child(S.document().schemaType("callToAction").documentId("callToAction")),
          S.listItem().title("Statistik Desa").icon(ChartUpwardIcon).child(S.documentTypeList("villageStatistic").title("Statistik Desa")),
        ]),
      ),
      S.listItem().title("Profil Desa").icon(BookIcon)
        .child(S.document().schemaType("villageProfile").documentId("villageProfile").title("Profil Desa")),
      S.listItem().title("Unsur Pemerintahan").icon(UsersIcon)
        .child(S.documentTypeList("organizationMember").title("Unsur Pemerintahan").defaultOrdering([{ field: "order", direction: "asc" }])),
      S.listItem().title("Profil Tokoh Desa").icon(StarIcon)
        .child(S.documentTypeList("villageFigure").title("Profil Tokoh Desa").defaultOrdering([{ field: "order", direction: "asc" }])),
      S.divider(),
      S.listItem().title("Redaksi & Informasi").icon(BookIcon).child(
        S.list().title("Publikasi Desa").items([
          S.listItem().title("Berita").child(S.documentTypeList("newsArticle").title("Berita")),
          S.listItem().title("Pengumuman").icon(BellIcon).child(S.documentTypeList("announcement").title("Pengumuman")),
          S.listItem().title("Kegiatan").icon(CalendarIcon).child(S.documentTypeList("villageActivity").title("Kegiatan Desa")),
        ]),
      ),
      S.listItem().title("Layanan Desa").icon(WrenchIcon).child(S.documentTypeList("villageService").title("Layanan Desa")),
      S.listItem().title("Dokumen Publik").icon(BookIcon).child(S.documentTypeList("publicDocument").title("Dokumen Publik")),
      S.listItem().title("Galeri Media").icon(ImageIcon).child(S.documentTypeList("galleryItem").title("Galeri Foto & Video")),
    ]);
