/**
 * Eren — Yerel geliştirme için başlangıç verisi.
 * Çalıştırma: npm run prisma:seed   (veya npx prisma db seed)
 *
 * Yalnızca herkese açık içerik eklenir (akademi modülleri, quiz, "Bu mesaj sahte mi?" örnekleri).
 * Gerçek kişisel veri ve kullanıcı hesabı eklenmez. Tekrar çalıştırmak güvenlidir (upsert).
 */
import { disconnectPrisma, getPrisma } from "../src/lib/prisma.js";

const modules = [
  {
    id: "mod_phishing_101",
    title: "Sahte SMS ve Oltalama (Phishing) Linklerini Tanıma",
    summary: "Kargo, banka ve kamu kurumu taklidi yapan zararlı bağlantıları ayırt etme rehberi.",
    level: "beginner",
    estimatedMinutes: 5,
    order: 1,
    contentMarkdown:
      "# Sahte SMS ve Linkleri Nasıl Anlarsınız?\n\nResmi kurumlar SMS ile doğrudan giriş şifresi veya kart bilgisi istemez. Alan adını mutlaka kontrol edin.",
  },
  {
    id: "mod_iban_fraud_102",
    title: "IBAN Dolandırıcılığı ve Sosyal Mühendislik",
    summary: "İkinci el satış siteleri ve sahte dekont yöntemlerine karşı korunma adımları.",
    level: "intermediate",
    estimatedMinutes: 7,
    order: 2,
    contentMarkdown:
      "# IBAN ve Sahte Dekont Tuzakları\n\nHesabınıza fiilen geçmeyen hiçbir havale dekontuna güvenmeyin ve tanımadığınız kişilere hesabınızı kullandırmayın.",
  },
  {
    id: "mod_2fa_security_201",
    title: "İki Aşamalı Doğrulama (2FA) ve Hesap Güvenliği",
    summary: "Parola sızıntılarına karşı authenticator uygulamaları ile hesaplarınızı kilitleyin.",
    level: "advanced",
    estimatedMinutes: 8,
    order: 3,
    contentMarkdown:
      "# Güçlü Hesap Koruması\n\nSMS yerine doğrulama uygulaması (TOTP) kullanarak SIM kart kopyalama saldırılarına karşı koruma sağlayın.",
  },
] as const;

const gameMessages = [
  {
    id: "game_kargo_1",
    content: "Kargonuz adres eksikliği nedeniyle depoda bekliyor. 24 saat içinde güncellemezseniz iade edilecek: ptt-kargo-takip.xyz",
    isFake: true,
    category: "kargo",
    explanation: "Resmi kargo firmaları .xyz gibi alan adları kullanmaz; aciliyet baskısı tipik bir oltalama işaretidir.",
  },
  {
    id: "game_banka_1",
    content: "Hesabınızda şüpheli işlem tespit edildi. Kartınızı bloke etmemek için şifrenizi bu numaraya SMS ile gönderin.",
    isFake: true,
    category: "banka",
    explanation: "Bankalar hiçbir zaman şifrenizi veya doğrulama kodunuzu SMS ile istemez.",
  },
  {
    id: "game_randevu_1",
    content: "Sayın kullanıcı, 12 Aralık saat 14:00 hastane randevunuz oluşturulmuştur. İptal için MHRS uygulamasını kullanabilirsiniz.",
    isFake: false,
    category: "saglik",
    explanation: "Link veya kişisel bilgi istemiyor, sizi resmi uygulamaya yönlendiriyor.",
  },
] as const;

async function main(): Promise<void> {
  const prisma = getPrisma();

  for (const module of modules) {
    await prisma.academyModule.upsert({
      where: { id: module.id },
      create: { ...module, published: true },
      update: { ...module, published: true },
    });
  }

  await prisma.quiz.upsert({
    where: { id: "quiz_phishing_101" },
    create: { id: "quiz_phishing_101", moduleId: "mod_phishing_101", title: "Oltalama mini quiz", published: true },
    update: { moduleId: "mod_phishing_101", title: "Oltalama mini quiz", published: true },
  });
  await prisma.quizQuestion.upsert({
    where: { id: "quiz_phishing_101_q1" },
    create: {
      id: "quiz_phishing_101_q1",
      quizId: "quiz_phishing_101",
      prompt: "Bankanızdan geldiğini söyleyen bir SMS doğrulama kodunuzu istiyor. Ne yaparsınız?",
      options: ["Kodu gönderirim", "Linke tıklarım", "Bankamı resmi numarasından ararım"],
      correctIndex: 2,
      explanation: "Doğrulama kodu kimseyle paylaşılmaz; şüphede bankanın resmi kanalı kullanılır.",
      order: 1,
    },
    update: {},
  });

  for (const message of gameMessages) {
    await prisma.gameMessage.upsert({
      where: { id: message.id },
      create: { ...message },
      update: { ...message },
    });
  }

  console.log(`Seed tamamlandı: ${modules.length} modül, 1 quiz, ${gameMessages.length} oyun mesajı.`);
}

main()
  .catch((error: unknown) => {
    console.error("Seed başarısız:", error);
    process.exitCode = 1;
  })
  .finally(() => disconnectPrisma());
