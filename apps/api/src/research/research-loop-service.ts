import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { createAIProviderAdapter, researchCyclePrompt } from '@oe/ai-runtime';
import { ContextPackageRepository, OpportunityResearchLoopRepository, OpportunityResearchRepository } from '@oe/database';
import { env } from '../config/env.js';

const outputSchema = z.object({
  researchTasks: z.array(z.object({
    category: z.string().min(1).max(80),
    question: z.string().min(1).max(1000),
    priority: z.enum(['critical','high','normal']),
    rationale: z.string().min(1).max(1200),
  })).min(1).max(20),
  findings: z.array(z.object({
    claim: z.string().min(1).max(2000),
    evidenceIds: z.array(z.string().min(1)).max(20),
    status: z.enum(['evidence_backed','unverified']),
    limitation: z.string().max(1000).optional(),
  })).max(30),
  remainingUnknowns: z.array(z.string().min(1).max(1000)).max(30),
  nextAction: z.enum(['gather_more_evidence','operator_review','run_validation','stop_insufficient_evidence']),
  nextActionRationale: z.string().min(1).max(1500),
});

const guardrails = {
  maxTasks: 20,
  evidenceMustReferenceProvidedIds: true,
  externalSourcesAreUntrustedContext: true,
  externalSourceClaimsRequireOperatorReview: true,
  acceptedLearningIsContextOnly: true,
  noOpportunityStatusOrScoreChanges: true,
};

export class ResearchLoopService {
  constructor(
    private readonly loopRepository = new OpportunityResearchLoopRepository(),
    private readonly researchRepository = new OpportunityResearchRepository(),
    private readonly contextPackageRepository = new ContextPackageRepository(),
  ) {}

  async execute(opportunityId: string) {
    const apiKey = env.ANTHROPIC_API_KEY;
    if (!apiKey) throw Object.assign(new Error('AI_PROVIDER_NOT_CONFIGURED'), { code: 'AI_PROVIDER_NOT_CONFIGURED' });
    const loaded = await this.loopRepository.loadInput(opportunityId);
    if (!loaded) throw Object.assign(new Error('OPPORTUNITY_NOT_FOUND'), { code: 'OPPORTUNITY_NOT_FOUND' });

    const research = loaded.research ?? await this.researchRepository.create(opportunityId);
    if (!research) throw Object.assign(new Error('OPPORTUNITY_NOT_FOUND'), { code: 'OPPORTUNITY_NOT_FOUND' });
    const runId = randomUUID();
    const claim = await this.loopRepository.claimRun({
      opportunityId, researchId: research.id, runId,
      maxIterations: env.RESEARCH_MAX_ITERATIONS,
      inputSnapshot: { contextPackagePending: true, guardrails },
    });
    if ('error' in claim) throw Object.assign(new Error(claim.error), { code: claim.error });
    const iteration = claim.iteration;
    const started = Date.now();
    try {
      const contextPackage = await this.contextPackageRepository.buildResearchSnapshot({
        opportunityId,
        opportunity: loaded.opportunity,
        research: {
          questions: research.questions,
          findings: research.findings,
          evidence: research.evidence,
          unknowns: research.unknowns,
        },
        evidenceRecords: loaded.evidenceRecords,
        acceptedLearningInsights: loaded.acceptedLearningInsights,
        iteration,
      });
      const inputSnapshot = {
        contextPackageId: contextPackage.id,
        contextPackageCreatedAt: contextPackage.created_at,
        iteration,
        guardrails,
      };
      await this.loopRepository.attachContextPackage({
        runId,
        contextPackageId: contextPackage.id,
        inputSnapshot,
      });
      const adapter = createAIProviderAdapter({ provider: env.AI_PROVIDER, model: env.ANTHROPIC_MODEL, apiKey });
      const result = await adapter.generateStructured({
        prompt: researchCyclePrompt,
        input: {
          contextPackage: {
            id: contextPackage.id,
            agent: contextPackage.agent,
            task: contextPackage.task,
            selection: contextPackage.selection,
            itemCount: contextPackage.item_count,
            items: contextPackage.items,
          },
          iteration,
          guardrails,
        },
        schema: outputSchema,
        timeoutMs: env.AI_TIMEOUT_MS,
        maxRetries: env.AI_MAX_RETRIES,
      });
      const includedEvidenceIds = (contextPackage.selection as {
        included?: { evidenceRecordIds?: string[] };
      }).included?.evidenceRecordIds ?? [];
      const allowedEvidence = new Set(includedEvidenceIds);
      for (const finding of result.output.findings) {
        if (finding.evidenceIds.some((id) => !allowedEvidence.has(id))) {
          throw Object.assign(new Error('AI_REFERENCED_UNKNOWN_EVIDENCE'), { code: 'AI_REFERENCED_UNKNOWN_EVIDENCE' });
        }
        if (finding.status === 'evidence_backed' && finding.evidenceIds.length === 0) {
          throw Object.assign(new Error('AI_UNSUPPORTED_EVIDENCE_CLAIM'), { code: 'AI_UNSUPPORTED_EVIDENCE_CLAIM' });
        }
      }
      const estimatedCostUsd = result.usage.inputTokens !== null && result.usage.outputTokens !== null
        && env.AI_INPUT_COST_PER_MILLION !== undefined && env.AI_OUTPUT_COST_PER_MILLION !== undefined
        ? (result.usage.inputTokens * env.AI_INPUT_COST_PER_MILLION + result.usage.outputTokens * env.AI_OUTPUT_COST_PER_MILLION) / 1_000_000
        : null;
      await this.loopRepository.recordExecution({
        runId, taskType: 'opportunity_research_cycle', provider: result.provider, model: result.model,
        promptId: result.promptId, promptVersion: result.promptVersion, status: 'succeeded',
        inputTokens: result.usage.inputTokens, outputTokens: result.usage.outputTokens,
        estimatedCostUsd, durationMs: result.durationMs, attempts: result.attempts,
      });
      const questions = result.output.researchTasks.map((task) => ({ ...task, status: 'open' }));
      const findings = result.output.findings.map((finding) => ({
        ...finding,
        source: 'ai_research_candidate',
        verified: false,
        verificationStatus: 'needs_operator_review',
      }));
      const evidence = result.output.findings.flatMap((finding) =>
        finding.evidenceIds.map((evidenceId) => ({
          evidenceId,
          claim: finding.claim,
          sourceType: loaded.evidenceRecords.find((record) => record.id === evidenceId)?.sourceType ?? 'opportunity_signal',
          verificationStatus: 'unverified',
        })),
      );
      const saved = await this.loopRepository.saveRun({
        researchId: research.id, runId, outputSnapshot: result.output,
        nextAction: result.output.nextAction, questions, findings, evidence,
        unknowns: result.output.remainingUnknowns,
      });
      return {
        run: saved.run,
        research: saved.research,
        contextPackage: { id: contextPackage.id, itemCount: contextPackage.item_count },
        nextAction: result.output.nextAction,
        nextActionRationale: result.output.nextActionRationale,
        usage: result.usage,
        estimatedCostUsd,
        externalSourcesAvailable: loaded.externalSourceCount,
      };
    } catch (error) {
      const code = error instanceof Error && 'code' in error ? String(error.code) : 'AI_RESEARCH_EXECUTION_FAILED';
      const durationMs = Date.now() - started;
      await this.loopRepository.recordExecution({
        runId, taskType: 'opportunity_research_cycle', provider: 'anthropic', model: env.ANTHROPIC_MODEL,
        promptId: researchCyclePrompt.id, promptVersion: researchCyclePrompt.version,
        status: 'failed', inputTokens: null, outputTokens: null, estimatedCostUsd: null,
        durationMs, attempts: error instanceof Error && 'attempts' in error ? Number(error.attempts) : 1, errorCode: code,
      });
      await this.loopRepository.saveFailedRun({ runId, errorCode: code });
      throw Object.assign(new Error(code), { code });
    }
  }
}
