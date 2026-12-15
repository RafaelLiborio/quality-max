# Quality Max Dev — App Mobile (Android & iOS)

Aplicativo oficial para desenvolvedores acompanharem seus cards, bugs reprovados pelo QA, evidências (prints/checklists) e enviarem correções de volta para validação, utilizando as APIs em produção (`https://quality-max.vercel.app`) e a identidade visual oficial do Quality Max.

## Testar imediatamente no celular (Expo Go — Android e iOS)

```bash
cd mobile
npm install
npx expo start
```

Escaneie o QR Code com o aplicativo **Expo Go** no Android ou na câmera do iPhone (iOS).

## Gerar APK (Android) e Build iOS (TestFlight / Interno) via EAS

```bash
cd mobile
npm install -g eas-cli
eas login
eas build:configure

# Gerar APK para instalação direta no Android:
eas build -p android --profile preview

# Gerar build iOS (TestFlight / App Store):
eas build -p ios --profile production
```

## Variável de ambiente opcional

Crie `mobile/.env` apenas se quiser apontar para um servidor local em vez da produção:

```env
EXPO_PUBLIC_API_URL=https://quality-max.vercel.app
```
