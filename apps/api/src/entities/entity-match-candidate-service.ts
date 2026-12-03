import { EntityRepository } from '@oe/database';

export class EntityMatchCandidateService {
  constructor(private readonly repository = new EntityRepository()) {}

  async scan(limit = 500) {
    return this.repository.generateMatchCandidates(limit);
  }

  async list(limit = 50) {
    return this.repository.listMatchCandidates(limit);
  }
}
