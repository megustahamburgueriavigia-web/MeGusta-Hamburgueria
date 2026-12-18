# Me Gusta • Painel para Android

APK de acesso ao painel para Android 8 ou superior. Abre /painel/ em uma aba personalizada do navegador padrão, ou em uma aba comum quando o navegador não oferece Custom Tabs. A interface, a sessão, os recursos de impressão e o funcionamento offline dependem do navegador. Use o mesmo navegador e a mesma conta até sincronizar as entregas. A primeira abertura requer internet. O cardápio continua separado.

Para compilar, execute bash android/build.sh com caminhos absolutos nas variáveis BUILD_TOOLS (Android 35), ANDROID_JAR (plataforma 35), ECJ (ecj-3.38.0.jar), KEYSTORE e PASSFILE (arquivo de uma linha). Mantenha o certificado de assinatura e a senha fora do Git. Atualizações do APK precisam da mesma chave e de versionCode maior. Alterações no painel web dispensam uma nova versão do APK.
