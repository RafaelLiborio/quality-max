import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AlertCircle, Eye, EyeOff, LogIn } from "lucide-react-native";
import { BrandHeaderLogo } from "@/components/BrandHeaderLogo";
import { GlassSurface } from "@/components/GlassSurface";
import { LiquidBackground } from "@/components/LiquidBackground";
import { LiquidButton } from "@/components/LiquidButton";
import { useAuth } from "@/context/AuthContext";

export default function LoginScreen() {
  const { palette, signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async () => {
    setErrorMsg(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setErrorMsg("Informe seu e-mail e senha para entrar.");
      return;
    }

    setSubmitting(true);
    try {
      await signIn(cleanEmail, password, rememberMe);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Não foi possível entrar. Verifique seus dados."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <LiquidBackground>
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
          >
            <BrandHeaderLogo />

            <GlassSurface
              radius={26}
              strong
              liveBlur
              elevated
              contentStyle={styles.cardBody}
            >
              <Text style={[styles.heading, { color: palette.text }]}>
                Entrar no Quality Max Dev
              </Text>
              <Text style={[styles.subtitle, { color: palette.textMuted }]}>
                Acompanhe seus cards, bugs do QA e envie correções direto pelo
                celular.
              </Text>

              {errorMsg ? (
                <View
                  style={[
                    styles.errorBox,
                    {
                      backgroundColor: palette.dangerSoft,
                      borderColor: palette.danger + "55",
                    },
                  ]}
                >
                  <AlertCircle size={16} color={palette.dangerText} />
                  <Text
                    style={[styles.errorText, { color: palette.dangerText }]}
                  >
                    {errorMsg}
                  </Text>
                </View>
              ) : null}

              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: palette.text }]}>
                  E-mail corporativo
                </Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="nome@empresa.com"
                  placeholderTextColor={palette.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  style={[
                    styles.input,
                    {
                      backgroundColor: palette.surfaceMuted,
                      borderColor: palette.glassBorder,
                      color: palette.text,
                    },
                  ]}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: palette.text }]}>
                  Senha
                </Text>
                <View
                  style={[
                    styles.passwordWrap,
                    {
                      backgroundColor: palette.surfaceMuted,
                      borderColor: palette.glassBorder,
                    },
                  ]}
                >
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Digite sua senha"
                    placeholderTextColor={palette.textMuted}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={[styles.passwordInput, { color: palette.text }]}
                  />
                  <TouchableOpacity
                    onPress={() => setShowPassword((v) => !v)}
                    style={styles.eyeButton}
                  >
                    {showPassword ? (
                      <EyeOff size={20} color={palette.textMuted} />
                    ) : (
                      <Eye size={20} color={palette.textMuted} />
                    )}
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.switchRow}>
                <Text style={[styles.switchLabel, { color: palette.text }]}>
                  Manter sessão neste aparelho
                </Text>
                <Switch
                  value={rememberMe}
                  onValueChange={setRememberMe}
                  trackColor={{
                    false: palette.surfaceMuted,
                    true: palette.brand,
                  }}
                  thumbColor="#ffffff"
                />
              </View>

              <LiquidButton
                label="Entrar"
                onPress={handleSubmit}
                loading={submitting}
                icon={<LogIn size={18} color="#ffffff" />}
                style={{ marginTop: 4 }}
              />
            </GlassSurface>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LiquidBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 20,
    gap: 24,
  },
  cardBody: {
    padding: 22,
    gap: 14,
  },
  heading: {
    fontSize: 21,
    fontWeight: "800",
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: "700",
  },
  input: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  passwordWrap: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  eyeButton: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 4,
  },
  switchLabel: {
    fontSize: 13.5,
    fontWeight: "600",
  },
});
