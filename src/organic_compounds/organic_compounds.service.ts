import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  OrganicCompound,
  OrganicCompoundStatus,
} from './entities/organic_compound.entity';
import { OrganicCompoundLike } from './entities/organic_compound_like.entity';
import { OrganicCompoundUser } from './entities/organic_compound_user.entity';

const CURRENT_USER_ID = 1;
const PENDING_IMAGE_URL = '/media/organic-compound-image-pending';
const PENDING_VIDEO_URL = '/media/organic-compound-video-pending';

@Injectable()
export class OrganicCompoundsService {
  constructor(
    @InjectRepository(OrganicCompound)
    private readonly organicCompoundsRepository: Repository<OrganicCompound>,
    @InjectRepository(OrganicCompoundUser)
    private readonly usersRepository: Repository<OrganicCompoundUser>,
    @InjectRepository(OrganicCompoundLike)
    private readonly likesRepository: Repository<OrganicCompoundLike>,
    private readonly dataSource: DataSource,
  ) {}

  async getFeedCard(id?: string, next?: string) {
    const numericId = id ? Number(id) : undefined;

    let query = this.organicCompoundsRepository
      .createQueryBuilder('organicCompound')
      .where('organicCompound.status = :status', {
        status: OrganicCompoundStatus.PUBLISHED,
      })
      .loadRelationCountAndMap('organicCompound.likeCount', 'organicCompound.likes')
      .orderBy('organicCompound.id', 'ASC')
      .limit(1);

    if (numericId && Number.isFinite(numericId)) {
      query = next === 'true'
        ? query.andWhere('organicCompound.id > :id', { id: numericId })
        : query.andWhere('organicCompound.id = :id', { id: numericId });
    }

    let organicCompound = await query.getOne();

    if (!organicCompound && numericId && next === 'true') {
      organicCompound = await this.organicCompoundsRepository
        .createQueryBuilder('organicCompound')
        .where('organicCompound.status = :status', {
          status: OrganicCompoundStatus.PUBLISHED,
        })
        .loadRelationCountAndMap('organicCompound.likeCount', 'organicCompound.likes')
        .orderBy('organicCompound.id', 'ASC')
        .limit(1)
        .getOne();
    }

    return organicCompound ? this.toViewModel(organicCompound) : null;
  }

  async getGrid(carbonCount?: string) {
    const query = this.organicCompoundsRepository
      .createQueryBuilder('organicCompound')
      .where('organicCompound.status = :status', {
        status: OrganicCompoundStatus.PUBLISHED,
      })
      .loadRelationCountAndMap('organicCompound.likeCount', 'organicCompound.likes')
      .orderBy('organicCompound.id', 'ASC');

    const normalizedCarbonCount = this.normalizeCarbonCount(carbonCount);
    if (normalizedCarbonCount !== null) {
      query.andWhere('organicCompound.carbonCount = :carbonCount', {
        carbonCount: normalizedCarbonCount,
      });
    }

    const organicCompounds = await query.getMany();
    const totalCount = await this.organicCompoundsRepository.count({
      where: { status: OrganicCompoundStatus.PUBLISHED },
    });

    return {
      organicCompounds: organicCompounds.map((item) => this.toViewModel(item)),
      totalCount,
      carbonCount: normalizedCarbonCount ?? '',
    };
  }

  async getDraftForCurrentUser() {
    const draft = await this.organicCompoundsRepository.findOne({
      where: {
        creatorId: CURRENT_USER_ID,
        status: OrganicCompoundStatus.DRAFT,
      },
    });
    return draft ? this.toViewModel(draft) : null;
  }

  async createDraft(
    name: string,
    imageName?: string,
    videoName?: string,
  ) {
    const cleanName = name?.trim();
    if (!cleanName) {
      throw new BadRequestException('Введите название');
    }
    if (!imageName?.trim() || !videoName?.trim()) {
      throw new BadRequestException('Выберите фото и видео');
    }

    const existingDraft = await this.organicCompoundsRepository.findOne({
      where: {
        creatorId: CURRENT_USER_ID,
        status: OrganicCompoundStatus.DRAFT,
      },
    });
    if (existingDraft) {
      return existingDraft;
    }

    const userCount = await this.usersRepository.count({
      where: { id: CURRENT_USER_ID },
    });
    if (userCount === 0) {
      throw new BadRequestException('В БД нет пользователя id=1');
    }

    const draft = this.organicCompoundsRepository.create({
      name: cleanName,
      shortDescription: null,
      status: OrganicCompoundStatus.DRAFT,
      imageUrl: PENDING_IMAGE_URL,
      videoUrl: PENDING_VIDEO_URL,
      carbonCount: null,
      hydrogenCount: null,
      creatorId: CURRENT_USER_ID,
      formedAt: null,
    });

    return this.organicCompoundsRepository.save(draft);
  }

  async publishDraft(
    shortDescription: string,
    carbonCountValue: string,
    hydrogenCountValue: string,
  ) {
    const draft = await this.organicCompoundsRepository.findOne({
      where: {
        creatorId: CURRENT_USER_ID,
        status: OrganicCompoundStatus.DRAFT,
      },
    });
    if (!draft) {
      throw new BadRequestException('Черновик не найден');
    }

    const description = shortDescription?.trim();
    const carbonCount = Number(carbonCountValue);
    const hydrogenCount = Number(hydrogenCountValue);

    if (
      !description ||
      !Number.isInteger(carbonCount) ||
      carbonCount <= 0 ||
      !Number.isInteger(hydrogenCount) ||
      hydrogenCount <= 0
    ) {
      throw new BadRequestException('Заполните описание и количество атомов C и H');
    }

    draft.shortDescription = description;
    draft.carbonCount = carbonCount;
    draft.hydrogenCount = hydrogenCount;
    draft.status = OrganicCompoundStatus.PUBLISHED;
    draft.formedAt = new Date();

    return this.organicCompoundsRepository.save(draft);
  }

  async deleteOrganicCompoundWithSql(id: number) {
    if (!Number.isSafeInteger(id) || id < 1 || id > 2_147_483_647) {
      return;
    }

    await this.dataSource.transaction(async (connection) => {
      await connection.query(
        `DECLARE organic_compound_to_delete CURSOR FOR
         SELECT id
         FROM organic_compounds
         WHERE id = $1 AND status = $2
         FOR UPDATE`,
        [id, OrganicCompoundStatus.PUBLISHED],
      );

      const [organicCompound] = await connection.query(
        'FETCH NEXT FROM organic_compound_to_delete',
      );
      if (organicCompound) {
        await connection.query(
          `UPDATE organic_compounds
           SET status = $1
           WHERE CURRENT OF organic_compound_to_delete`,
          [OrganicCompoundStatus.DELETED],
        );
      }
      await connection.query('CLOSE organic_compound_to_delete');
    });
  }

  private normalizeCarbonCount(value?: string) {
    if (value === undefined || value.trim() === '') {
      return null;
    }
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 30) {
      return null;
    }
    return parsed;
  }

  private toViewModel(organicCompound: OrganicCompound) {
    const compound = organicCompound as OrganicCompound & { likeCount?: number };
    return {
      ...compound,
      imageUrl: compound.imageUrl === PENDING_IMAGE_URL ? null : compound.imageUrl,
      videoUrl: compound.videoUrl === PENDING_VIDEO_URL ? null : compound.videoUrl,
      likeCount: compound.likeCount ?? 0,
      displayFormula: this.buildFormula(compound.carbonCount, compound.hydrogenCount),
    };
  }

  private buildFormula(carbonCount: number | null, hydrogenCount: number | null) {
    if (carbonCount === null || hydrogenCount === null) {
      return '—';
    }
    const carbon = carbonCount === 1 ? 'C' : `C${carbonCount}`;
    const hydrogen = hydrogenCount === 1 ? 'H' : `H${hydrogenCount}`;
    return `${carbon}${hydrogen}`;
  }
}
