"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { getExamPlan } from "../exam-documents";
import { isWebbLiveMode } from "../webb-runtime-mode.ts";
import { getTGAT3BlueprintPreset, type TGAT3AnswerRule } from "../tgat3-scoring";
import { defaultAnswerScoringRules, initialExamSectionSettings } from "./admin-domain-fixtures";
import type {
  DemoAnswerScoringRule,
  DemoExamDocument,
  DemoExamSectionSetting,
  DemoExamSet,
  DemoProduct,
} from "./admin-domain-types";
import { useAdminMockData } from "./useAdminMockData";
import { fetchAdminExamPartSettingsApi, saveAdminExamPartSettingsApi } from "./webb-admin-api";
import { buildLiveAdminExamPlan } from "./live-exam-plan";
import type { AdminExamPartSettings } from "./admin-exam-part-settings-contract";
import { readAuthoredPdfAnswer } from "./authored-pdf-answer";
import { isProductBoundToExamSet } from "./admin-catalog-selection";

export function useAdminExamContent({
  activeScreen,
  selectedExamProductId,
  selectedExamSetId,
  initialSetId,
  initialPartId,
  products,
  examSets,
  setExamSets,
  examSectionSettings,
  setExamSectionSettings,
  trialExamSectionSettings,
  setTrialExamSectionSettings,
  examDocuments,
  logAction,
}: {
  activeScreen: string;
  selectedExamProductId: string;
  selectedExamSetId: string;
  initialSetId?: string;
  initialPartId?: string;
  products: DemoProduct[];
  examSets: DemoExamSet[];
  setExamSets: (next: DemoExamSet[] | ((current: DemoExamSet[]) => DemoExamSet[])) => void;
  examSectionSettings: DemoExamSectionSetting[];
  setExamSectionSettings: (
    next: DemoExamSectionSetting[] | ((current: DemoExamSectionSetting[]) => DemoExamSectionSetting[]),
  ) => void;
  trialExamSectionSettings: DemoExamSectionSetting[];
  setTrialExamSectionSettings: (
    next: DemoExamSectionSetting[] | ((current: DemoExamSectionSetting[]) => DemoExamSectionSetting[]),
  ) => void;
  examDocuments: DemoExamDocument[];
  logAction: (action: string, target: string, notice?: "success" | "info" | "none") => void;
}) {
  const isLive = isWebbLiveMode();
  const [sectionSettingsState, setSectionSettingsState] =
    useState<{ selection: string; draft: DemoExamSectionSetting | null }>();
  const [selectedLiveSettingsPartId, setSelectedLiveSettingsPartId] = useState(initialPartId || "");
  const [livePartSettings, setLivePartSettings] = useState<{
    selection: string;
    byId: Record<string, AdminExamPartSettings>;
  }>();
  const [liveAnswerSelection, setLiveAnswerSelection] = useState("");

  useEffect(() => {
    if (initialPartId) {
      setSelectedLiveSettingsPartId(initialPartId);
    }
  }, [initialPartId]);

  const answerKeyProductId = isLive ? selectedExamProductId : selectedExamProductId || "tgat1";
  const answerKeyStorageProductId =
    activeScreen === "trial-exams"
      ? `trial-${answerKeyProductId}`
      : answerKeyProductId;
  const effectiveExamSetId =
    (selectedExamSetId && !selectedExamSetId.includes(":") ? selectedExamSetId : "") ||
    (initialSetId && !initialSetId.includes(":") ? initialSetId : "") ||
    selectedExamSetId;
  const selectedExamProduct = products.find((product) =>
    product.id === answerKeyProductId &&
    (activeScreen !== "trial-exams" || !effectiveExamSetId || product.examSetId === effectiveExamSetId),
  ) || null;
  const selectedExamSet = examSets.find((set) =>
    set.id === effectiveExamSetId && isProductBoundToExamSet(selectedExamProduct, set),
  ) || null;
  const requiredPartIds = selectedExamProduct?.requiredPartIds || [];
  const requiredPartKeys = new Set(requiredPartIds.map((id) => id.trim().toLocaleLowerCase()));
  const settingsParts = (selectedExamSet?.parts || [])
    .filter((part) => requiredPartIds.length === 0 || requiredPartKeys.has(part.id.toLocaleLowerCase()) || requiredPartKeys.has(part.code.toLocaleLowerCase()))
    .sort((left, right) => left.position - right.position);
  const allSetParts = [...(selectedExamSet?.parts || [])].sort((left, right) => left.position - right.position);
  const allSetPartIds = allSetParts.map((part) => part.id).join("|");
  const settingsPartId = allSetParts.find((part) => part.id === selectedLiveSettingsPartId || part.code === selectedLiveSettingsPartId)?.id
    || (initialPartId && allSetParts.some((p) => p.id === initialPartId) ? initialPartId : "")
    || settingsParts[0]?.id
    || (requiredPartIds.length === 1 ? requiredPartIds[0] : "");
  const answerKeySetName = selectedExamSet?.name || "";
  const selection = isLive ? `${effectiveExamSetId}:${settingsPartId}` : "";
  const currentSelection = useRef(selection);
  currentSelection.current = selection;
  const sectionSettingsDraft = sectionSettingsState?.selection === selection ? sectionSettingsState.draft : null;
  const setSectionSettingsDraft: React.Dispatch<React.SetStateAction<DemoExamSectionSetting | null>> = (input) => {
    setSectionSettingsState((previous) => {
      if (currentSelection.current !== selection) return previous;
      const draft = previous?.selection === selection ? previous.draft : null;
      return { selection, draft: typeof input === "function" ? input(draft) : input };
    });
  };
  const livePartSettingsById = livePartSettings?.selection === selection ? livePartSettings.byId : {};

  useEffect(() => {
    setSelectedLiveSettingsPartId((current) => {
      if (!current) return "";
      const existsInSet = allSetParts.some((part) => part.id === current || part.code === current);
      return existsInSet ? current : "";
    });
  }, [effectiveExamSetId, allSetPartIds]);
  const activeExamSectionSettings =
    activeScreen === "trial-exams"
      ? trialExamSectionSettings
      : examSectionSettings;

  const getManagedExamPlan = (
    productId: string,
    examSet = "A",
    mappedPartIds?: readonly string[],
  ) => {
    if (isLive) {
      const livePlan = buildLiveAdminExamPlan(allSetParts, livePartSettingsById);
      if (livePlan.questionCount > 0) return livePlan;
    }
    const base = getExamPlan(productId, examSet, mappedPartIds);
    const product = products.find((item) => item.id === productId);
    const configuredIds = base.sections.length === 0
      ? []
      : mappedPartIds?.length
        ? [...mappedPartIds]
        : base.sourceSet && product?.sectionIds?.length
          ? product.sectionIds
          : base.sections.map((section) => section.id);
    const clientOrder = new Map(
      base.sections.map((section, index) => [section.id, index]),
    );
    const ids = [...configuredIds].sort((left, right) => {
      const leftOrder = clientOrder.get(left) ?? Number.MAX_SAFE_INTEGER;
      const rightOrder = clientOrder.get(right) ?? Number.MAX_SAFE_INTEGER;
      return leftOrder - rightOrder;
    });
    let answerIndexStart = 0;
    let questionStart = 1;
    const sections = ids.map((id) => {
      const source =
        activeExamSectionSettings.find((item) => item.id === id || item.id === id.toLowerCase()) ||
        initialExamSectionSettings.find((item) => item.id === id || item.id === id.toLowerCase()) || {
          id,
          title: id,
          questionCount: 0,
          durationMinutes: 0,
          choiceCount: 4,
          scoreMaximum: 100,
          responseMode: "single",
        };
      const original = getExamPlan(id, "A").sections[0];
      const sectionId = original?.id || source?.id || id;
      const sectionTitle = source?.title || original?.title || id;
      const sectionChoiceCount = Math.max(source?.choiceCount ?? 4, original?.choiceCount ?? 4);
      const section = {
        ...original,
        ...source,
        id: sectionId,
        title: sectionTitle,
        examPdf: original?.examPdf || "",
        solutionPdf: original?.solutionPdf || "",
        questionStart,
        answerIndexStart,
        questionCount: base.sourceSet ? (source?.questionCount ?? original?.questionCount ?? 0) : 0,
        durationMinutes: base.sourceSet ? (source?.durationMinutes ?? original?.durationMinutes ?? 0) : 0,
        choiceCount: sectionChoiceCount,
      };
      answerIndexStart += section.questionCount;
      questionStart += section.questionCount;
      return section;
    });
    return {
      ...base,
      sections: base.sections.length > 0 ? sections : [],
      questionCount:
        sections.reduce((sum, section) => sum + section.questionCount, 0) ||
        base.questionCount,
      durationMinutes:
        sections.reduce((sum, section) => sum + section.durationMinutes, 0) ||
        base.durationMinutes,
      hasSuppliedExam: sections.length > 0 && base.hasSuppliedExam,
    };
  };

  const selectedSectionSettingSource = activeExamSectionSettings.find(
    (section) => section.id === answerKeyProductId,
  );
  const selectedSectionDefaultChoiceCount = selectedSectionSettingSource
    ? getExamPlan(selectedSectionSettingSource.id, "A").sections[0]
        ?.choiceCount || 2
    : 2;
  const selectedSectionSetting = selectedSectionSettingSource
    ? {
        ...selectedSectionSettingSource,
        choiceCount: Math.max(
          selectedSectionSettingSource.choiceCount,
          selectedSectionDefaultChoiceCount,
        ),
      }
    : null;

  useEffect(() => {
    if (isLive) return;
    setSectionSettingsDraft(
      selectedSectionSetting ? { ...selectedSectionSetting } : null,
    );
  }, [
    answerKeyProductId,
    selectedSectionSetting?.questionCount,
    selectedSectionSetting?.durationMinutes,
    selectedSectionSetting?.choiceCount,
    selectedSectionSetting?.scoreMaximum,
    selectedSectionSetting?.responseMode,
  ]);

  useEffect(() => {
    const usesContentScreen = ["trial-exams", "real-exams", "exam-management", "content"].includes(activeScreen);
    const targetSetId = effectiveExamSetId && !effectiveExamSetId.includes(":") ? effectiveExamSetId : selectedExamSetId;
    if (!isLive || !usesContentScreen || !targetSetId || targetSetId.includes(":")) return;
    let active = true;

    const loadSettings = async () => {
      const partsToLoad = allSetParts;
      if (!partsToLoad.length && settingsPartId) {
        const direct = await fetchAdminExamPartSettingsApi(targetSetId, settingsPartId).catch(() => null);
        if (!active || !direct) return;
        setLivePartSettings({ selection, byId: { [settingsPartId]: direct } });
        setSectionSettingsDraft({
          id: settingsPartId,
          title: settingsPartId,
          questionCount: direct.questionCount,
          questionStart: direct.questionStart ?? 1,
          durationMinutes: direct.durationMinutes,
          choiceCount: direct.choiceCount,
          scoreMaximum: direct.scoreMaximum,
          responseMode: direct.responseMode,
          categories: direct.categories || [],
          categoryScoring: direct.categoryScoring,
          hideMultipleAnswerLabels: direct.hideMultipleAnswerLabels,
        });
        return;
      }
      if (!partsToLoad.length) return;

      let settingsById: Record<string, AdminExamPartSettings>;
      if (isLive) {
        const entries = await Promise.all(partsToLoad.map(async (part) => {
          const liveSetting = await fetchAdminExamPartSettingsApi(targetSetId, part.id).catch(() => null);
          return [
            part.id,
            liveSetting || part.settings || null,
          ] as const;
        }));
        if (!active) return;
        settingsById = Object.fromEntries(
          entries.filter((entry): entry is readonly [string, AdminExamPartSettings] => entry[1] !== null)
        );
      } else {
        const preloadedEntries = partsToLoad
          .filter((part): part is typeof part & { settings: AdminExamPartSettings } => Boolean(part.settings))
          .map((part) => [part.id, part.settings] as const);
        const missingParts = partsToLoad.filter((part) => part.settings === undefined);

        if (missingParts.length === 0) {
          settingsById = Object.fromEntries(preloadedEntries);
        } else {
          const entries = await Promise.all(partsToLoad.map(async (part) => [
            part.id,
            part.settings !== undefined ? part.settings : await fetchAdminExamPartSettingsApi(targetSetId, part.id),
          ] as const));
          if (!active) return;
          settingsById = Object.fromEntries(entries.filter((entry): entry is readonly [string, AdminExamPartSettings] => entry[1] !== null));
        }
      }

      setLivePartSettings({ selection, byId: settingsById });
      const selectedSettings = settingsPartId ? settingsById[settingsPartId] : undefined;
      const part = allSetParts.find((item) => item.id === settingsPartId);
      if (selectedSettings) {
        setSectionSettingsDraft({
          id: settingsPartId,
          title: part?.title || part?.code || settingsPartId,
          questionCount: selectedSettings.questionCount,
          questionStart: selectedSettings.questionStart ?? 1,
          durationMinutes: selectedSettings.durationMinutes,
          choiceCount: selectedSettings.choiceCount,
          scoreMaximum: selectedSettings.scoreMaximum,
          responseMode: selectedSettings.responseMode,
          categories: selectedSettings.categories || [],
          categoryScoring: selectedSettings.categoryScoring,
          hideMultipleAnswerLabels: selectedSettings.hideMultipleAnswerLabels,
        });
      } else if (activeScreen === "trial-exams" && settingsPartId) {
        setSectionSettingsDraft({
          id: settingsPartId,
          title: part?.title || part?.code || "พาร์ททดลองสอบ",
          questionCount: 8,
          questionStart: 1,
          durationMinutes: 15,
          choiceCount: 4,
          scoreMaximum: 110,
          responseMode: "single",
          categories: [],
        });
      } else {
        setSectionSettingsDraft(null);
      }
    };

    void loadSettings();
    return () => { active = false; };
  }, [activeScreen, isLive, effectiveExamSetId, selectedExamSetId, allSetPartIds, selectedExamProduct?.id, settingsPartId, answerKeyProductId]);

  const answerKeyStorageSet = encodeURIComponent(effectiveExamSetId || answerKeySetName);
  const [answerKeyState, setAnswerKey, answerKeyLoaded] = useAdminMockData<string[]>(
    `answer-key:${answerKeyStorageProductId}:${answerKeyStorageSet}`,
    isLive ? [] : ["1", "3", "2", "4", "1"],
    undefined,
    { livePolicy: "ephemeral", liveValue: [] },
  );
  const answerKeyPlan = isLive
    ? buildLiveAdminExamPlan(allSetParts, livePartSettingsById, settingsPartId, sectionSettingsDraft)
    : getManagedExamPlan(answerKeyProductId, answerKeySetName, selectedExamSet?.sectionIds);
  const showPartialScoreColumn =
    answerKeyProductId !== "tgat1" && answerKeyProductId !== "tgat2";
  const tgatPartOrder = ["tgat1", "tgat2", "tgat3"];
  const selectedTgatPartIndex = tgatPartOrder.indexOf(answerKeyProductId);
  const selectedAnswerPart = isLive ? answerKeyPlan.sections[0] : answerKeyPlan.sections.find(
    (section) => section.id === answerKeyProductId,
  );
  const answerKeyQuestionNumberOffset = selectedAnswerPart
    ? Math.max(0, selectedAnswerPart.questionStart - 1)
    : 0;
  const tgatQuestionRanges = answerKeyPlan.sections.map((section) => ({
    id: section.id.toLocaleUpperCase(),
    start: section.questionStart,
    end: section.questionStart + section.questionCount - 1,
  }));
  const expectedAnswerCount = answerKeyPlan.questionCount;
  const [answerScoringRulesState, setAnswerScoringRules, answerScoringRulesLoaded] =
    useAdminMockData<DemoAnswerScoringRule[]>(
      `answer-scoring:${answerKeyStorageProductId}:${answerKeyStorageSet}`,
      isLive ? [] : defaultAnswerScoringRules(
        answerKeyProductId,
        expectedAnswerCount,
        answerKeyPlan.sections,
      ),
      undefined,
      { livePolicy: "ephemeral", liveValue: [] },
    );
  const [reviewedAnswersState, setReviewedAnswers] =
    useAdminMockData<Record<string, boolean>>(
      `reviewed-answers:${answerKeyStorageProductId}:${answerKeyStorageSet}`,
      selectedExamSet?.contentStatus === "เผยแพร่"
        ? Object.fromEntries(
            Array.from(
              {
                length: getManagedExamPlan(answerKeyProductId, answerKeySetName)
                  .questionCount,
              },
              (_, index) => [String(index), true],
            ),
          )
        : {},
      undefined,
      { livePolicy: "ephemeral", liveValue: {} },
    );
  const currentPart = allSetParts.find((p) => p.id === settingsPartId || p.code === settingsPartId);
  const isTgat3Product =
    answerKeyProductId === "tgat3" ||
    answerKeyProductId.startsWith("tgat3") ||
    answerKeyProductId.startsWith("tgat-3") ||
    (selectedExamProduct?.name?.toLowerCase().includes("tgat3") ?? false) ||
    (selectedExamProduct?.name?.toLowerCase().includes("tgat-3") ?? false) ||
    (currentPart?.code?.toLowerCase().includes("tgat3") ?? false) ||
    (currentPart?.title?.toLowerCase().includes("tgat3") ?? false) ||
    (settingsPartId?.toLowerCase().includes("tgat3") ?? false) ||
    Boolean(livePartSettingsById[settingsPartId]?.answers?.some((answer) => answer.scoring));
  const [tgat3RulesState, setTgat3Rules, tgat3RulesLoaded] = useAdminMockData<TGAT3AnswerRule[]>(
    `tgat3-dynamic-rules:${answerKeyStorageSet}`,
    isLive ? [] : getTGAT3BlueprintPreset(),
    undefined,
    { livePolicy: "ephemeral", liveValue: [] },
  );

  useEffect(() => {
    if (!isLive || !settingsPartId || livePartSettings?.selection !== selection) return;
    const settings = livePartSettingsById[settingsPartId];
    if (settings?.answers && Array.isArray(settings.answers) && settings.answers.length > 0) {
      setAnswerKey(settings.answers.map((a) => a.value));
      setAnswerScoringRules(settings.answers.map((a) => ({
        responseType: (a.type || settings.responseMode || "single") as DemoAnswerScoringRule["responseType"],
        maxScore: typeof a.score === "number" ? a.score : 1,
        partialScore: 0,
        ...(a.categoryId ? { categoryId: a.categoryId } : {}),
      })));
      if (isTgat3Product) {
        setTgat3Rules(settings.answers.map((answer, idx) => readAuthoredPdfAnswer(answer, {
          id: `q_rule_${idx + 1}`,
          // TGAT3 rules use Part-local ordinals; the UI applies the global offset once.
          questionNumber: idx + 1,
          choiceCount: settings.choiceCount || 4,
          partId: idx < 15 ? "part1" : idx < 30 ? "part2" : idx < 45 ? "part3" : "part4",
          partTitle: idx < 15 ? "1. การสร้างคุณค่าและนวัตกรรม" : idx < 30 ? "2. การแก้ไขปัญหาที่ซับซ้อน" : idx < 45 ? "3. การบริหารจัดการอารมณ์" : "4. การเป็นพลเมืองที่มีส่วนร่วม",
        }, settings.answers!.length)));
      }
    } else {
      setAnswerKey([]);
      setAnswerScoringRules([]);
      if (isTgat3Product) {
        setTgat3Rules([]);
      }
    }
    setReviewedAnswers({});
    setLiveAnswerSelection(selection);
  }, [isLive, settingsPartId, selection, livePartSettings, isTgat3Product]);
  const hasCurrentAnswers = !isLive || liveAnswerSelection === selection;
  const answerKey = hasCurrentAnswers ? answerKeyState : [];
  const answerScoringRules = hasCurrentAnswers ? answerScoringRulesState : [];
  const reviewedAnswers = hasCurrentAnswers ? reviewedAnswersState : {};
  const tgat3Rules = hasCurrentAnswers ? tgat3RulesState : [];

  async function saveSectionSettings(showSuccessToast = true): Promise<boolean> {
    if (!sectionSettingsDraft) return false;
    const setting = { ...sectionSettingsDraft };
    if (isLive) {
      if (!settingsPartId) {
        toast.error("สินค้านี้ยังไม่มี Part ที่ผูกกับ Exam Set จึงบันทึกการตั้งค่าไม่ได้");
        return false;
      }
      if (![setting.questionCount, setting.questionStart ?? 1, setting.durationMinutes, setting.choiceCount, setting.scoreMaximum]
        .every((value) => Number.isInteger(value) && value > 0) ||
        setting.choiceCount < 2 || setting.choiceCount > 10 || !["single", "multiple", "linked"].includes(setting.responseMode)) {
        toast.error("กรอกจำนวนข้อ เวลา ตัวเลือก คะแนนเต็ม และรูปแบบคำตอบให้ครบก่อนบันทึก");
        return false;
      }
      try {
        const targetSetId = effectiveExamSetId && !effectiveExamSetId.includes(":") ? effectiveExamSetId : selectedExamSetId;
        const finalQuestionCount = setting.questionCount;
        const currentAnswers = livePartSettingsById[settingsPartId]?.answers || (
          answerKey.length > 0 ? answerKey.map((val, idx) => ({
            value: String(val),
            score: typeof answerScoringRules[idx]?.maxScore === "number" ? answerScoringRules[idx].maxScore : 1,
            type: answerScoringRules[idx]?.responseType || "single",
            ...(answerScoringRules[idx]?.categoryId ? { categoryId: answerScoringRules[idx].categoryId } : {}),
          })) : undefined
        );
        const answersToSend = currentAnswers ? [...currentAnswers] : undefined;
        const saved = await saveAdminExamPartSettingsApi(targetSetId, settingsPartId, {
          questionCount: finalQuestionCount,
          questionStart: setting.questionStart ?? 1,
          durationMinutes: setting.durationMinutes,
          choiceCount: setting.choiceCount,
          scoreMaximum: setting.scoreMaximum,
          responseMode: setting.responseMode as "single" | "multiple" | "linked",
          categories: setting.categories || [],
          categoryScoring: setting.categoryScoring,
          hideMultipleAnswerLabels: setting.hideMultipleAnswerLabels,
          ...(answersToSend && answersToSend.length > 0 ? { answers: answersToSend } : {}),
        });
        setSectionSettingsDraft({ ...setting, ...saved });
        setLivePartSettings((current) => currentSelection.current === selection
          ? { selection, byId: { ...current?.byId, [settingsPartId]: saved } }
          : current);
        if (answersToSend && answersToSend.length > 0) {
          setAnswerKey(answersToSend.map((a) => a.value));
          setAnswerScoringRules(answersToSend.map((a) => ({
            responseType: (a.type || saved.responseMode || "single") as DemoAnswerScoringRule["responseType"],
            maxScore: typeof a.score === "number" ? a.score : 1,
            partialScore: 0,
            ...(a.categoryId ? { categoryId: a.categoryId } : {}),
          })));
        }
        setExamSets((currentSets) =>
          currentSets.map((set) =>
            set.id === targetSetId
              ? {
                  ...set,
                  parts: set.parts?.map((part) =>
                    part.id === settingsPartId ? { ...part, settings: saved } : part,
                  ),
                }
              : set,
          ),
        );
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("webb-exam-part-settings-updated", {
              detail: { examSetId: targetSetId, partId: settingsPartId, settings: saved },
            }),
          );
        }
        if (showSuccessToast) toast.success("บันทึกการตั้งค่าพาร์ทลงฐานข้อมูล WebB แล้ว");
        return true;
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "บันทึกการตั้งค่าพาร์ทไม่สำเร็จ");
        return false;
      }
    }
    const defaultChoiceCount =
      getExamPlan(setting.id, "A").sections[0]?.choiceCount || 2;
    if (
      ![
        setting.questionCount,
        setting.durationMinutes,
        setting.choiceCount,
        setting.scoreMaximum,
      ].every((value) => Number.isInteger(value) && value > 0)
    ) {
      toast.error("จำนวนข้อ เวลา ตัวเลือก และคะแนนเต็มต้องมากกว่า 0");
      return false;
    }
    if (
      setting.choiceCount < defaultChoiceCount ||
      setting.choiceCount > 10
    ) {
      setSectionSettingsDraft({
        ...setting,
        choiceCount: defaultChoiceCount,
      });
      toast.error(
        `จำนวนตัวเลือก ${setting.title} ต้องไม่น้อยกว่า ${defaultChoiceCount} และไม่เกิน 10 ตัวเลือก`,
      );
      return false;
    }
    const nextSettings = activeExamSectionSettings.map((section) =>
      section.id === setting.id ? setting : section,
    );
    if (activeScreen === "trial-exams") {
      setTrialExamSectionSettings(nextSettings);
    } else {
      setExamSectionSettings(nextSettings);
      if (setting.id === "tgat3") {
        const isAvailableChoice = (value: string) => {
          const choice = Number(value);
          return Number.isInteger(choice) && choice >= 1 && choice <= setting.choiceCount;
        };
        setTgat3Rules((current) =>
          current.map((rule) => ({
            ...rule,
            choiceCount: setting.choiceCount,
            singleCorrectChoice: isAvailableChoice(rule.singleCorrectChoice || "")
              ? rule.singleCorrectChoice
              : "1",
            targetChoices: rule.targetChoices?.filter(isAvailableChoice),
            weightedScores: rule.weightedScores
              ? Object.fromEntries(
                  Object.entries(rule.weightedScores).filter(([choice]) =>
                    isAvailableChoice(choice),
                  ),
                )
              : undefined,
            acceptedPairs: rule.acceptedPairs?.filter(
              (pair) =>
                isAvailableChoice(pair.q1) && isAvailableChoice(pair.q2),
            ),
          })),
        );
      }
      setExamSets((current) =>
        current.map((set) => {
          if (set.name !== "A" || !set.productId) return set;
          const product = products.find((item) => item.id === set.productId);
          const ids = product?.sectionIds?.length
            ? product.sectionIds
            : getExamPlan(set.productId, set.name).sections.map(
                (section) => section.id,
              );
          const questionCount = ids.reduce(
            (sum, id) =>
              sum +
              (nextSettings.find((item) => item.id === id)?.questionCount || 0),
            0,
          );
          return ids.some((id) => id === setting.id) ? { ...set, questionCount } : set;
        }),
      );
    }
    logAction("ปรับโครงสร้างข้อสอบรายพาร์ท", setting.title, "none");
    if (showSuccessToast) toast.success("บันทึกการตั้งค่าพาร์ทแล้ว");
    return true;
  }

  // Do not force auto-fill mock answers, scoring rules, or TGAT3 rules when empty.
  // Respect user-authored entries and user deletions so "ลบทั้งหมด" and "ลบรายข้อ" persist correctly.

  useEffect(() => {
    if (isLive || !answerScoringRulesLoaded || !answerKeyLoaded) return;
    if (answerKeyProductId === "tgat3") return;
    const hasTgat3 = answerKeyPlan.sections.some(
      (section) => section.id === "tgat3",
    );
    if (!hasTgat3) return;

    const canonicalRules = defaultAnswerScoringRules(
      answerKeyProductId,
      expectedAnswerCount,
      answerKeyPlan.sections,
    );
    let rulesChanged = false;
    let answersChanged = false;
    const nextAnswers = [...answerKey];
    const nextRules = answerScoringRules.map((rule, index) => {
      const section = answerKeyPlan.sections.find(
        (item) =>
          index >= item.answerIndexStart &&
          index < item.answerIndexStart + item.questionCount,
      );
      if (section?.id !== "tgat3") return rule;

      const canonical = canonicalRules[index];
      const answer = nextAnswers[index] || "";
      const validAnswer =
        canonical.responseType === "single"
          ? /^[A-E]$/i.test(answer)
          : canonical.responseType === "multiple"
            ? /^\d+(\s*,\s*\d+)+$/.test(answer)
            : /^[A-E]\s*\/\s*[A-E]$/i.test(answer);
      if (!validAnswer) {
        nextAnswers[index] =
          canonical.responseType === "multiple"
            ? "1,2"
            : canonical.responseType === "linked"
              ? "A/D"
              : "A";
        answersChanged = true;
      }
      if (
        rule.responseType !== canonical.responseType ||
        rule.maxScore !== canonical.maxScore ||
        rule.partialScore !== canonical.partialScore
      ) {
        rulesChanged = true;
        return canonical;
      }
      return rule;
    });

    if (rulesChanged) setAnswerScoringRules(nextRules);
    if (answersChanged) {
      setAnswerKey(nextAnswers);
      setReviewedAnswers((current) => {
        const next = { ...current };
        answerKeyPlan.sections
          .filter((section) => section.id === "tgat3")
          .forEach((section) => {
            for (
              let index = section.answerIndexStart;
              index < section.answerIndexStart + section.questionCount;
              index += 1
            ) {
              if (nextAnswers[index] !== answerKey[index]) delete next[index];
            }
          });
        return next;
      });
    }
  }, [
    answerKey,
    answerKeyLoaded,
    answerKeyPlan,
    answerKeyProductId,
    answerScoringRules,
    answerScoringRulesLoaded,
    expectedAnswerCount,
    isLive,
    setAnswerKey,
    setAnswerScoringRules,
    setReviewedAnswers,
  ]);

  function hasExamFileForSet(productId: string, examSet = "A") {
    const plan = getManagedExamPlan(productId, examSet);
    if (plan.hasSuppliedExam) return true;
    if (!plan.sections.length) return false;
    const documents = examDocuments.filter(
      (document) =>
        document.productId === productId &&
        document.examSet === examSet &&
        Boolean(document.trial) === (activeScreen === "trial-exams"),
    );
    return plan.sections.every((part) =>
      documents.some((document) => document.sectionId === part.id),
    );
  }

  return {
    selectedExamSet,
    settingsParts,
    settingsPartId,
    setSelectedLiveSettingsPartId,
    answerKeyProductId,
    answerKeySetName,
    sectionSettingsDraft,
    setSectionSettingsDraft,
    saveSectionSettings,
    getManagedExamPlan,
    answerKeyPlan,
    showPartialScoreColumn,
    selectedTgatPartIndex,
    tgatQuestionRanges,
    answerKeyQuestionNumberOffset,
    isTgat3Product,
    tgat3Rules,
    setTgat3Rules,
    answerKey,
    setAnswerKey,
    answerScoringRules,
    setAnswerScoringRules,
    reviewedAnswers,
    setReviewedAnswers,
    hasExamFileForSet,
  };
}

