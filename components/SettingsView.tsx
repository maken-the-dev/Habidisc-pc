import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Image, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { APP_ICONS } from '../constants/brand';
import { THEME_IDS, THEME_LABELS, ThemeId } from '../constants/themes';
import { useAppTheme } from '../contexts/ThemeContext';
import { useDeviceLayout } from '../hooks/useDeviceLayout';
import { Habit } from '../types/habit';
import { chooseHabitExportFile, exportHabitsFile, HabitBackupFile, parseHabitExport } from '../utils/habitTransfer';

interface SettingsViewProps {
  habits: Habit[];
  templates: { id: string; name: string }[];
  activeTemplateId: string;
  onBack: () => void;
  onSwitchTemplate: (id: string) => void;
  onRenameTemplate: (id: string, name: string) => void;
  onDeleteTemplate: (id: string) => void;
  onCreateTemplate: (name: string) => void;
  onImportHabits: (
    habits: Habit[],
    name: string,
    onProgress?: (done: number, total: number, habitName: string) => void
  ) => void | Promise<void>;
  onMergeHabits: (
    choices: { habit: Habit; action: 'replace' | 'skip' }[],
    onProgress?: (done: number, total: number, habitName: string) => void
  ) => void | Promise<void>;
  isPro: boolean;
  onRequirePro: () => void;
}

const PRO_THEMES = new Set<ThemeId>(['ember', 'alpha']);

function isProTheme(id: ThemeId) {
  return PRO_THEMES.has(id);
}

export function SettingsView({
  habits,
  templates,
  activeTemplateId,
  onBack,
  onSwitchTemplate,
  onRenameTemplate,
  onDeleteTemplate,
  onCreateTemplate,
  onImportHabits,
  onMergeHabits,
  isPro,
  onRequirePro,
}: SettingsViewProps) {
  const { theme, themeId, setThemeId } = useAppTheme();
  const { compact, width, dialogWidth } = useDeviceLayout();
  const themeIcon = compact ? 28 : width >= 768 ? 40 : 32;
  const activeTemplate = templates.find(template => template.id === activeTemplateId);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [importDraft, setImportDraft] = useState<Habit[] | null>(null);
  const [importName, setImportName] = useState('');
  const [importChoices, setImportChoices] = useState<Record<number, 'replace' | 'skip'>>({});
  const [importing, setImporting] = useState(false);
  const [importStatus, setImportStatus] = useState('Reading your file…');
  const [importHabitName, setImportHabitName] = useState('');
  const [importNotice, setImportNotice] = useState<{ title: string; message: string } | null>(null);
  const [importFiles, setImportFiles] = useState<HabitBackupFile[] | null>(null);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  const handleExport = async () => {
    if (habits.length === 0) {
      Alert.alert('No habits', 'Add a habit before exporting.');
      return;
    }
    try {
      const name = await exportHabitsFile(habits, activeTemplate?.name);
      Alert.alert('Saved', `${name} was saved to the folder you picked.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not save habits.';
      if (/cancel/i.test(message)) return;
      Alert.alert('Export failed', message);
    }
  };

  const showImportError = (error: unknown) => {
    const message = error instanceof Error ? error.message : 'Could not import habits.';
    if (/cancel/i.test(message)) return;
    setImportNotice({ title: 'Import failed', message });
  };

  const reportAdded = (done: number, _total: number, habitName: string) => {
    setImportStatus(`${done} added…`);
    setImportHabitName(habitName);
  };

  const finishImport = async (
    run: (onProgress: (done: number, total: number, habitName: string) => void) => Promise<void>,
    notice: { title: string; message: string }
  ) => {
    setImportStatus('1 added…');
    setImportHabitName('');
    setImporting(true);
    setImportNotice(null);
    await new Promise(resolve => setTimeout(resolve, 40));
    try {
      await run(reportAdded);
      setImportNotice(notice);
    } catch (error) {
      showImportError(error);
    } finally {
      setImporting(false);
    }
  };

  const importBackup = async (file: HabitBackupFile) => {
    setImportFiles(null);
    setImportStatus('Reading your file…');
    setImportHabitName('');
    setImporting(true);
    setImportNotice(null);
    await new Promise(resolve => setTimeout(resolve, 40));
    try {
      const imported = parseHabitExport(await file.read());
      if (habits.length === 0) {
        setImportStatus('1 added…');
        setImportHabitName('');
        await new Promise(resolve => setTimeout(resolve, 40));
        await onImportHabits(imported, activeTemplate?.name || 'My habits', reportAdded);
        const count = imported.length;
        setImportNotice({
          title: 'Imported',
          message: `${count} habit${count === 1 ? '' : 's'} loaded.`,
        });
        return;
      }
      const stamp = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
      setImportName(`Imported ${stamp}`);
      setImportChoices(Object.fromEntries(imported.map((_, index) => [index, 'replace'])));
      setImportDraft(imported);
    } catch (error) {
      showImportError(error);
    } finally {
      setImporting(false);
    }
  };

  const handleImport = async () => {
    try {
      const chosen = await chooseHabitExportFile();
      if (Array.isArray(chosen)) {
        setImportFiles(chosen);
        return;
      }
      await importBackup(chosen);
    } catch (error) {
      showImportError(error);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: theme.colors.bg }]}>
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <TouchableOpacity
          style={[styles.backButton, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}
          onPress={onBack}
          activeOpacity={0.7}
        >
          <Ionicons name="chevron-back" size={26} color={theme.colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: theme.colors.text }]}>Settings</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Theme</Text>
          <View style={styles.themeList}>
            {THEME_IDS.map(id => {
              const active = themeId === id;
              const label = THEME_LABELS[id];
              const locked = !isPro && isProTheme(id);
              return (
                <TouchableOpacity
                  key={id}
                  style={[
                    styles.themeRowItem,
                    {
                      backgroundColor: active ? theme.colors.primarySoft : theme.colors.surfaceAlt,
                      borderColor: active ? theme.colors.primary : theme.colors.border,
                      opacity: locked ? 0.72 : 1,
                      minHeight: compact ? 52 : 60,
                      paddingHorizontal: compact ? 10 : 14,
                    },
                  ]}
                  accessibilityLabel={locked ? `${label}, Pro` : label}
                  onPress={() => {
                    if (locked) {
                      onRequirePro();
                      return;
                    }
                    setThemeId(id);
                  }}
                  activeOpacity={0.8}
                >
                  <Image
                    source={APP_ICONS[id]}
                    style={{ width: themeIcon, height: themeIcon, borderRadius: 8 }}
                    resizeMode="contain"
                  />
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.themeLabel,
                      { color: active ? theme.colors.primary : theme.colors.text, fontSize: compact ? 15 : 17 },
                    ]}
                  >
                    {label}
                  </Text>
                  {locked ? <Ionicons name="lock-closed" size={compact ? 16 : 18} color={theme.colors.primary} /> : null}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.colors.text, marginBottom: 0 }]}>Templates</Text>
            <TouchableOpacity
              style={[styles.addButton, { backgroundColor: theme.colors.primary }]}
              onPress={() => onCreateTemplate(`Template ${templates.length + 1}`)}
              accessibilityLabel="New template"
              activeOpacity={0.8}
            >
              <Ionicons name="add" size={20} color="#ffffff" />
            </TouchableOpacity>
          </View>
          
          <View style={styles.templateList}>
            {templates.map(template => {
              const active = template.id === activeTemplateId;
              const editing = editingId === template.id;
              return (
                <View
                  key={template.id}
                  style={[
                    styles.templatePill,
                    {
                      backgroundColor: active ? theme.colors.primarySoft : theme.colors.surfaceAlt,
                      borderColor: active ? theme.colors.primary : theme.colors.border,
                    },
                  ]}
                >
                  {editing ? (
                    <TextInput
                      value={nameDraft}
                      onChangeText={setNameDraft}
                      autoFocus
                      placeholder="Template name"
                      placeholderTextColor={theme.colors.textMuted}
                      style={[styles.pillInput, { color: theme.colors.text }]}
                      onSubmitEditing={() => {
                        onRenameTemplate(template.id, nameDraft);
                        setEditingId(null);
                      }}
                    />
                  ) : (
                    <TouchableOpacity
                      style={styles.pillName}
                      onPress={() => onSwitchTemplate(template.id)}
                      activeOpacity={0.7}
                    >
                      <Text
                        numberOfLines={1}
                        style={{ flex: 1, color: active ? theme.colors.primary : theme.colors.text, fontWeight: '700', fontSize: 15 }}
                      >
                        {template.name}
                      </Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={styles.pillAction}
                    onPress={() => {
                      if (editing) {
                        onRenameTemplate(template.id, nameDraft);
                        setEditingId(null);
                        return;
                      }
                      setNameDraft(template.name);
                      setEditingId(template.id);
                    }}
                    accessibilityLabel={editing ? 'Save template name' : 'Edit template'}
                  >
                    <Ionicons name={editing ? 'checkmark' : 'pencil-outline'} size={18} color={theme.colors.primary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.pillAction}
                    onPress={() => {
                      if (templates.length <= 1) {
                        Alert.alert('Keep one template', 'Add another template before deleting this one.');
                        return;
                      }
                      const remove = () => {
                        if (editingId === template.id) setEditingId(null);
                        onDeleteTemplate(template.id);
                      };
                      if (Platform.OS === 'web') {
                        if (typeof window !== 'undefined' && window.confirm(`Delete ${template.name}? Its habits will be removed.`)) {
                          remove();
                        }
                        return;
                      }
                      Alert.alert('Delete template', `Delete ${template.name}? Its habits will be removed.`, [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Delete', style: 'destructive', onPress: remove },
                      ]);
                    }}
                    accessibilityLabel="Delete template"
                  >
                    <Ionicons name="trash-outline" size={18} color={theme.colors.trendDown ?? '#E11D48'} />
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Import / Export</Text>
          <View style={styles.row}>
            <TouchableOpacity
              style={[styles.button, { backgroundColor: theme.colors.primary }]}
              onPress={handleExport}
              activeOpacity={0.8}
            >
              <Ionicons name="share-outline" size={16} color="#ffffff" />
              <Text style={styles.buttonText}>Export</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.button, { backgroundColor: theme.colors.primarySoft, borderWidth: 1, borderColor: theme.colors.primary }]}
              onPress={handleImport}
              activeOpacity={0.8}
            >
              <Ionicons name="download-outline" size={16} color={theme.colors.primary} />
              <Text style={[styles.buttonText, { color: theme.colors.primary }]}>Import</Text>
            </TouchableOpacity>
          </View>

          {importDraft && (
            <View style={styles.importDraft}>
              <Text style={[styles.hint, { color: theme.colors.textMuted, marginTop: 0 }]}>
                Name this template before adding {importDraft.length} habit{importDraft.length === 1 ? '' : 's'}.
              </Text>
              <TextInput
                value={importName}
                onChangeText={setImportName}
                placeholder="Template name"
                placeholderTextColor={theme.colors.textMuted}
                style={[styles.nameInput, { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceAlt }]}
              />
              <View style={styles.row}>
                <TouchableOpacity
                  style={[styles.button, { backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border }]}
                  onPress={() => setImportDraft(null)}
                >
                  <Text style={[styles.buttonText, { color: theme.colors.text }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.button, { backgroundColor: theme.colors.primary }]}
                  onPress={() => {
                    const count = importDraft.length;
                    const draft = importDraft;
                    const name = importName;
                    setImportDraft(null);
                    finishImport(
                      (onProgress) => Promise.resolve(onImportHabits(draft, name, onProgress)),
                      { title: 'Imported', message: `${count} habit${count === 1 ? '' : 's'} loaded.` }
                    );
                  }}
                >
                  <Text style={styles.buttonText}>New template</Text>
                </TouchableOpacity>
              </View>
              <Text style={[styles.hint, { color: theme.colors.textMuted }]}>
                Or keep {activeTemplate?.name || 'this template'} and choose each habit.
              </Text>
              {importDraft.map((habit, index) => {
                const match = habits.find(item =>
                  item.id === habit.id || item.name.trim().toLowerCase() === habit.name.trim().toLowerCase()
                );
                const choice = importChoices[index] ?? 'replace';
                return (
                  <View key={`${habit.id}-${index}`} style={styles.importHabit}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ color: theme.colors.text, fontWeight: '700' }} numberOfLines={1}>{habit.name}</Text>
                      <Text style={{ color: theme.colors.textMuted, fontSize: 12 }} numberOfLines={1}>
                        {match ? `Matches ${match.name}` : 'New habit'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => setImportChoices(prev => ({ ...prev, [index]: 'replace' }))}
                      style={[styles.choice, { borderColor: theme.colors.primary, backgroundColor: choice === 'replace' ? theme.colors.primary : 'transparent' }]}
                    >
                      <Text style={{ color: choice === 'replace' ? '#ffffff' : theme.colors.primary, fontWeight: '700', fontSize: 12 }}>
                        {match ? 'Replace' : 'Add'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setImportChoices(prev => ({ ...prev, [index]: 'skip' }))}
                      style={[styles.choice, { borderColor: theme.colors.border, backgroundColor: choice === 'skip' ? theme.colors.text : 'transparent' }]}
                    >
                      <Text style={{ color: choice === 'skip' ? theme.colors.surface : theme.colors.text, fontWeight: '700', fontSize: 12 }}>
                        Skip
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
              <TouchableOpacity
                style={[styles.button, { backgroundColor: theme.colors.primarySoft, borderWidth: 1, borderColor: theme.colors.primary, marginTop: 8 }]}
                onPress={() => {
                  const count = importDraft.filter((_, index) => (importChoices[index] ?? 'replace') !== 'skip').length;
                  const choices = importDraft.map((habit, index) => ({
                    habit,
                    action: importChoices[index] ?? 'replace' as const,
                  }));
                  setImportDraft(null);
                  finishImport(
                    (onProgress) => Promise.resolve(onMergeHabits(choices, onProgress)),
                    { title: 'Updated', message: `${count} habit${count === 1 ? '' : 's'} loaded.` }
                  );
                }}
              >
                <Text style={[styles.buttonText, { color: theme.colors.primary }]}>Update this template</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>

      <Modal visible={importing || !!importNotice || !!importFiles} transparent animationType="fade" onRequestClose={() => { if (importing) return; setImportNotice(null); setImportFiles(null); }}>
        <View style={styles.overlay}>
          <View style={[styles.popup, { width: dialogWidth, backgroundColor: theme.colors.dialogBg, borderColor: theme.colors.dialogBorder }]}>
            {importFiles ? (
              <>
                <Text style={[styles.popupTitle, { color: theme.colors.dialogInk, marginTop: 0 }]}>Choose a file</Text>
                <Text style={[styles.popupMessage, { color: theme.colors.dialogMuted }]}>
                  Pick the habit backup in this folder.
                </Text>
                <ScrollView style={styles.fileList} showsVerticalScrollIndicator={false}>
                  {importFiles.map((file, index) => (
                    <TouchableOpacity
                      key={`${file.name}-${index}`}
                      style={[styles.fileRow, { borderColor: theme.colors.dialogBorder, backgroundColor: theme.colors.dialogFill }]}
                      onPress={() => { importBackup(file); }}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="document-text-outline" size={18} color={theme.colors.primary} />
                      <Text style={[styles.fileName, { color: theme.colors.dialogInk }]} numberOfLines={1}>{file.name}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
                <TouchableOpacity
                  style={[styles.popupButton, { backgroundColor: theme.colors.primarySoft, borderWidth: 1, borderColor: theme.colors.primary }]}
                  onPress={() => setImportFiles(null)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.buttonText, { color: theme.colors.primary }]}>Cancel</Text>
                </TouchableOpacity>
              </>
            ) : importing ? (
              <>
                <ActivityIndicator size="large" color={theme.colors.primary} />
                <Text style={[styles.popupTitle, { color: theme.colors.dialogInk }]}>Importing habits</Text>
                <Text style={[styles.popupCount, { color: theme.colors.dialogInk }]}>
                  {importStatus}
                </Text>
                {importHabitName ? (
                  <Text style={[styles.popupMessage, { color: theme.colors.dialogMuted }]} numberOfLines={1}>
                    {importHabitName}
                  </Text>
                ) : null}
              </>
            ) : importNotice ? (
              <>
                <View style={[styles.popupMark, { backgroundColor: theme.colors.primarySoft }]}>
                  <Ionicons
                    name={importNotice.title === 'Import failed' ? 'alert-circle-outline' : 'checkmark'}
                    size={28}
                    color={importNotice.title === 'Import failed' ? (theme.colors.trendDown ?? theme.colors.primary) : theme.colors.primary}
                  />
                </View>
                <Text style={[styles.popupTitle, { color: theme.colors.dialogInk }]}>{importNotice.title}</Text>
                <Text style={[styles.popupMessage, { color: theme.colors.dialogMuted }]}>{importNotice.message}</Text>
                <TouchableOpacity
                  style={[styles.popupButton, { backgroundColor: theme.colors.primary }]}
                  onPress={() => setImportNotice(null)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.buttonText}>OK</Text>
                </TouchableOpacity>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.8,
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
  },
  themeList: {
    gap: 8,
  },
  themeRowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    gap: 12,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  themeLabel: {
    flex: 1,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
  },
  hint: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 12,
  },
  nameInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  addButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  templateList: {
    gap: 8,
    marginBottom: 12,
  },
  templatePill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 999,
    paddingLeft: 16,
    paddingRight: 6,
    minHeight: 48,
  },
  pillName: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
    paddingVertical: 10,
  },
  pillInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    paddingVertical: 8,
  },
  pillAction: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  importDraft: {
    marginBottom: 12,
  },
  importHabit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  choice: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  button: {
    flex: 1,
    minHeight: 42,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  popup: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
  },
  popupMark: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  popupTitle: {
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.3,
    marginTop: 14,
  },
  popupCount: {
    fontSize: 28,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.4,
    marginTop: 10,
  },
  popupMessage: {
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 8,
  },
  popupButton: {
    alignSelf: 'stretch',
    minHeight: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  fileList: {
    alignSelf: 'stretch',
    maxHeight: 280,
    marginTop: 14,
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 8,
  },
  fileName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
  },
});
