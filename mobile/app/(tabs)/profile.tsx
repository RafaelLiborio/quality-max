import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Bell, Link2, LogOut, Moon, Send, Sun } from "lucide-react-native";
import { sendTestPushApi } from "@/api/client";
import { BrandHeaderLogo } from "@/components/BrandHeaderLogo";
import { GlassSurface } from "@/components/GlassSurface";
import { LiquidBackground } from "@/components/LiquidBackground";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { getInitials } from "@/utils/text";

export default function ProfileScreen() {
  const {
    token,
    user,
    themeMode,
    palette,
    pushStatusLabel,
    setThemeMode,
    refreshPushRegistration,
    signOut,
  } = useAuth();
  const { linkedDeveloperIds } = useData();
  const [testingPush, setTestingPush] = useState(false);

  const handleTestPush = async () => {
    if (!token) return;
    setTestingPush(true);
    try {
      await refreshPushRegistration();
      const res = await sendTestPushApi(token);
      if (res.sent > 0) {
        Alert.alert(
          "Push enviado!",
          `Disparo realizado para ${res.sent} dispositivo(s) registrado(s).`
        );
      } else if (!res.fcm_configured) {
        Alert.alert(
          "Firebase ainda pendente no servidor",
          "O servidor recebeu o pedido, mas a chave do Firebase (FCM) ainda precisa ser vinculada na Vercel."
        );
      } else if (res.tokens_count === 0) {
        Alert.alert(
          "Token do aparelho indisponível",
          `${pushStatusLabel}. Confira se o APK possui google-services.json e permissão de notificações.`
        );
      } else {
        Alert.alert(
          "Aviso",
          "Token registrado, mas o serviço Push não confirmou entrega neste aparelho."
        );
      }
    } catch (err) {
      Alert.alert(
        "Erro no teste",
        err instanceof Error ? err.message : "Erro ao testar notificação Push."
      );
    } finally {
      setTestingPush(false);
    }
  };

  const handleSignOut = () => {
    Alert.alert("Sair da conta", "Deseja desconectar este aparelho?", [
      { text: "Cancelar", style: "cancel" },
      { text: "Sair", style: "destructive", onPress: () => void signOut() },
    ]);
  };

  return (
    <LiquidBackground>
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <BrandHeaderLogo compact />

          <GlassSurface radius={22} strong contentStyle={styles.cardBody}>
            <View style={styles.userRow}>
              <LinearGradient
                colors={palette.brandGradient}
                style={styles.avatarRing}
              >
                {user?.avatar_url ? (
                  <Image
                    source={{ uri: user.avatar_url }}
                    style={styles.avatarImg}
                  />
                ) : (
                  <View
                    style={[
                      styles.avatarFallback,
                      { backgroundColor: palette.brand },
                    ]}
                  >
                    <Text style={styles.avatarText}>
                      {getInitials(user?.full_name)}
                    </Text>
                  </View>
                )}
              </LinearGradient>
              <View style={styles.userInfo}>
                <Text style={[styles.name, { color: palette.text }]}>
                  {user?.full_name || "Usuário"}
                </Text>
                <Text style={[styles.email, { color: palette.textMuted }]}>
                  {user?.email}
                </Text>
                <View
                  style={[
                    styles.rolePill,
                    { backgroundColor: palette.brandSoft },
                  ]}
                >
                  <Text style={[styles.roleText, { color: palette.brand }]}>
                    {user?.job_title || "Dev"}
                  </Text>
                </View>
              </View>
            </View>
          </GlassSurface>

          <GlassSurface radius={22} contentStyle={styles.cardBody}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Preferências do App
            </Text>

            <View style={styles.settingRow}>
              <View style={styles.settingLabelWrap}>
                {themeMode === "dark" ? (
                  <Moon size={18} color={palette.brand} />
                ) : (
                  <Sun size={18} color={palette.brand} />
                )}
                <Text style={[styles.settingLabel, { color: palette.text }]}>
                  Tema Escuro
                </Text>
              </View>
              <Switch
                value={themeMode === "dark"}
                onValueChange={(val) =>
                  void setThemeMode(val ? "dark" : "light")
                }
                trackColor={{
                  false: palette.surfaceMuted,
                  true: palette.brand,
                }}
                thumbColor="#ffffff"
              />
            </View>

            <View
              style={[
                styles.divider,
                { backgroundColor: palette.glassBorder },
              ]}
            />

            <View style={styles.settingRow}>
              <View style={styles.settingLabelWrap}>
                <Bell size={18} color={palette.brand} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.settingLabel, { color: palette.text }]}>
                    Push Notifications
                  </Text>
                  <Text
                    style={[styles.settingSub, { color: palette.textMuted }]}
                  >
                    {pushStatusLabel}
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={refreshPushRegistration}>
                <Text style={[styles.actionLink, { color: palette.brand }]}>
                  Atualizar
                </Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              activeOpacity={0.85}
              disabled={testingPush}
              onPress={() => void handleTestPush()}
              style={[
                styles.testPushBtn,
                {
                  backgroundColor: palette.brandSoft,
                  borderColor: palette.brand + "44",
                  opacity: testingPush ? 0.65 : 1,
                },
              ]}
            >
              {testingPush ? (
                <ActivityIndicator size="small" color={palette.brand} />
              ) : (
                <>
                  <Send size={15} color={palette.brand} />
                  <Text style={[styles.testPushText, { color: palette.brand }]}>
                    Enviar Push de Teste
                  </Text>
                </>
              )}
            </TouchableOpacity>

            <View
              style={[
                styles.divider,
                { backgroundColor: palette.glassBorder },
              ]}
            />

            <View style={styles.settingRow}>
              <View style={styles.settingLabelWrap}>
                <Link2 size={18} color={palette.brand} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.settingLabel, { color: palette.text }]}>
                    Vínculo Dev ↔ Usuário
                  </Text>
                  <Text
                    style={[styles.settingSub, { color: palette.textMuted }]}
                  >
                    {linkedDeveloperIds.length > 0
                      ? `${linkedDeveloperIds.length} cadastro(s) vinculado(s)`
                      : "Nenhum cadastro vinculado (mostrando todo o board)"}
                  </Text>
                </View>
              </View>
            </View>
          </GlassSurface>

          <TouchableOpacity activeOpacity={0.85} onPress={handleSignOut}>
            <GlassSurface
              radius={16}
              tintColor={palette.dangerSoft}
              borderColor={palette.danger + "55"}
              contentStyle={styles.logoutBtn}
            >
              <LogOut size={18} color={palette.dangerText} />
              <Text style={[styles.logoutText, { color: palette.dangerText }]}>
                Sair da conta
              </Text>
            </GlassSurface>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    </LiquidBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: {
    padding: 16,
    gap: 16,
    paddingBottom: 112,
  },
  cardBody: {
    padding: 16,
    gap: 14,
  },
  userRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  avatarRing: {
    width: 62,
    height: 62,
    borderRadius: 31,
    padding: 2.5,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImg: {
    width: 57,
    height: 57,
    borderRadius: 29,
  },
  avatarFallback: {
    width: 57,
    height: 57,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "800",
  },
  userInfo: {
    flex: 1,
    gap: 4,
  },
  name: {
    fontSize: 17,
    fontWeight: "800",
  },
  email: {
    fontSize: 13,
  },
  rolePill: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    marginTop: 2,
  },
  roleText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "800",
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  settingLabelWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  settingLabel: {
    fontSize: 14,
    fontWeight: "700",
  },
  settingSub: {
    fontSize: 12,
    marginTop: 2,
  },
  actionLink: {
    fontSize: 13,
    fontWeight: "700",
  },
  testPushBtn: {
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  testPushText: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  divider: {
    height: 1,
    opacity: 0.65,
  },
  logoutBtn: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  logoutText: {
    fontSize: 14.5,
    fontWeight: "700",
  },
});
