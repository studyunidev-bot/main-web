import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
import { webbPrisma } from '../src/server/webb/prisma';
import { randomUUID } from 'crypto';

async function seed() {
  console.log('Seeding complete exam catalog...');

  const adminUser = await webbPrisma.user.findFirstOrThrow({
    where: { email: { in: ['demo-web-b@studyunith.local', 'webb-closeout-owner@example.invalid'] } }
  });

  // 1. Get Families
  const tgatFamily = await webbPrisma.webbExamFamily.findUniqueOrThrow({ where: { code: 'TGAT' } });
  const tpatFamily = await webbPrisma.webbExamFamily.findUniqueOrThrow({ where: { code: 'TPAT' } });
  const alevelFamily = await webbPrisma.webbExamFamily.findUniqueOrThrow({ where: { code: 'ALEVEL' } });
  const netsatFamily = await webbPrisma.webbExamFamily.findUniqueOrThrow({ where: { code: 'NETSAT' } });

  // 2. Ensure TPAT2 subject exists
  let tpat2Subject = await webbPrisma.webbSubject.findUnique({
    where: { familyId_code: { familyId: tpatFamily.id, code: 'TPAT2' } }
  });
  if (!tpat2Subject) {
    const tpat2Group = await webbPrisma.webbSubjectGroup.findFirst({
      where: { familyId: tpatFamily.id, code: 'TPAT2' }
    });
    tpat2Subject = await webbPrisma.webbSubject.create({
      data: {
        id: randomUUID(),
        familyId: tpatFamily.id,
        subjectGroupId: tpat2Group?.id ?? null,
        code: 'TPAT2',
        name: 'TPAT2 ความถนัดศิลปกรรมศาสตร์',
        description: 'ความถนัดศิลปกรรมศาสตร์',
        position: 2,
        visibility: 'DRAFT',
      }
    });
    console.log('Created TPAT2 subject');
  }

  // 3. SEED TGAT (4 sets: A, B, C, D)
  // Ensure TGAT set A
  let tgatSetA = await webbPrisma.webbExamSet.findFirst({
    where: { familyId: tgatFamily.id, name: 'A' }
  });
  if (!tgatSetA) {
    tgatSetA = await webbPrisma.webbExamSet.create({
      data: {
        id: 'tgat-a',
        code: 'tgat-set-a',
        name: 'A',
        familyId: tgatFamily.id,
        position: 1,
        legacyVersionLabel: 'TGAT',
      }
    });
  }

  // TGAT Parts
  const tgatPartsDef = [
    { id: 'tgat1-part', code: 'TGAT1', title: 'TGAT1 การสื่อสารภาษาอังกฤษ', position: 1, questionCount: 60, durationMinutes: 60, choiceCount: 4, scoreMaximum: 100 },
    { id: 'tgat2-part', code: 'TGAT2', title: 'TGAT2 การคิดอย่างมีเหตุผล', position: 2, questionCount: 80, durationMinutes: 60, choiceCount: 5, scoreMaximum: 100 },
    { id: 'tgat3-part', code: 'TGAT3', title: 'TGAT3 สมรรถนะการทำงาน', position: 3, questionCount: 60, durationMinutes: 60, choiceCount: 4, scoreMaximum: 100 },
  ];

  const tgatPartRecords: Record<string, string> = {};
  for (const p of tgatPartsDef) {
    let part = await webbPrisma.webbExamPart.findFirst({
      where: { examSetId: tgatSetA.id, OR: [{ id: p.id }, { code: p.code }] }
    });
    if (!part) {
      part = await webbPrisma.webbExamPart.create({
        data: {
          id: p.id,
          examSetId: tgatSetA.id,
          code: p.code,
          title: p.title,
          position: p.position,
        }
      });
    }
    tgatPartRecords[p.id] = part.id;

    // Part settings
    await webbPrisma.webbSystemSetting.upsert({
      where: { settingKey: `exam-part-settings:${tgatSetA.id}:${part.id}` },
      create: {
        settingKey: `exam-part-settings:${tgatSetA.id}:${part.id}`,
        updatedById: adminUser.id,
        value: {
          questionCount: p.questionCount,
          durationMinutes: p.durationMinutes,
          choiceCount: p.choiceCount,
          scoreMaximum: p.scoreMaximum,
          examFileName: '',
          answerFileName: '',
          contentStatus: 'Draft',
          answers: [],
        }
      },
      update: { updatedById: adminUser.id }
    });
  }

  // TGAT Set A component offers
  const tgatOffersDef = [
    { id: 'tgat-a-tgat1', prodCode: 'tgat1', name: 'TGAT1 · การสื่อสารภาษาอังกฤษ', price: 100, payPrice: 110, parts: [tgatPartRecords['tgat1-part']] },
    { id: 'tgat-a-tgat2', prodCode: 'tgat2', name: 'TGAT2 · การคิดอย่างมีเหตุผล', price: 100, payPrice: 110, parts: [tgatPartRecords['tgat2-part']] },
    { id: 'tgat-a-tgat3', prodCode: 'tgat3', name: 'TGAT3 · สมรรถนะการทำงาน', price: 100, payPrice: 110, parts: [tgatPartRecords['tgat3-part']] },
    { id: 'tgat-a-tgat23', prodCode: 'tgat23', name: 'TGAT2 + TGAT3', price: 180, payPrice: 198, parts: [tgatPartRecords['tgat2-part'], tgatPartRecords['tgat3-part']] },
  ];

  for (const off of tgatOffersDef) {
    let prod = await webbPrisma.webbProduct.findFirst({
      where: { OR: [{ id: off.prodCode }, { code: off.prodCode }] }
    });
    if (!prod) {
      prod = await webbPrisma.webbProduct.create({
        data: {
          id: off.prodCode,
          code: off.prodCode,
          name: off.name,
          isActive: true,
          isOnSale: false,
        }
      });
    }
    let offer = await webbPrisma.webbOffer.findUnique({ where: { id: off.id } });
    if (!offer) {
      offer = await webbPrisma.webbOffer.create({
        data: {
          id: off.id,
          productId: prod.id,
          code: `offer-${off.id}`,
          name: off.name,
          price: off.price,
          payPrice: off.payPrice,
          status: 'DRAFT',
          requiredParts: off.parts,
        }
      });
    }
    const binding = await webbPrisma.webbOfferSet.findUnique({
      where: { offerId_examSetId: { offerId: offer.id, examSetId: tgatSetA.id } }
    });
    if (!binding) {
      await webbPrisma.webbOfferSet.create({
        data: {
          offerId: offer.id,
          examSetId: tgatSetA.id,
          position: 1,
        }
      });
    }
  }

  // TGAT Sets B, C, D (each has 1 offer: Full TGAT)
  for (const setName of ['B', 'C', 'D']) {
    const setCode = `tgat-${setName.toLowerCase()}`;
    let set = await webbPrisma.webbExamSet.findFirst({
      where: { familyId: tgatFamily.id, name: setName }
    });
    if (!set) {
      set = await webbPrisma.webbExamSet.create({
        data: {
          id: setCode,
          code: `set-${setCode}`,
          name: setName,
          familyId: tgatFamily.id,
          position: setName.charCodeAt(0) - 64,
          legacyVersionLabel: 'TGAT',
        }
      });
    }
    // Parts for set
    const partIds: string[] = [];
    for (const p of tgatPartsDef) {
      let part = await webbPrisma.webbExamPart.findFirst({
        where: { examSetId: set.id, code: p.code }
      });
      if (!part) {
        part = await webbPrisma.webbExamPart.create({
          data: {
            id: `${set.id}-${p.code}`,
            examSetId: set.id,
            code: p.code,
            title: p.title,
            position: p.position,
          }
        });
      }
      partIds.push(part.id);
      await webbPrisma.webbSystemSetting.upsert({
        where: { settingKey: `exam-part-settings:${set.id}:${part.id}` },
        create: {
          settingKey: `exam-part-settings:${set.id}:${part.id}`,
          updatedById: adminUser.id,
          value: { questionCount: p.questionCount, durationMinutes: p.durationMinutes, choiceCount: p.choiceCount, scoreMaximum: p.scoreMaximum, answers: [] }
        },
        update: { updatedById: adminUser.id }
      });
    }

    // Offer for set
    const offerId = `tgat-${setName.toLowerCase()}-full`;
    let offer = await webbPrisma.webbOffer.findUnique({ where: { id: offerId } });
    if (!offer) {
      let prod = await webbPrisma.webbProduct.findUnique({ where: { code: `tgat-full-${setName.toLowerCase()}` } });
      if (!prod) {
        prod = await webbPrisma.webbProduct.create({
          data: {
            id: `tgat-full-${setName.toLowerCase()}`,
            code: `tgat-full-${setName.toLowerCase()}`,
            name: `Full TGAT ชุด ${setName}`,
            isActive: true,
          }
        });
      }
      offer = await webbPrisma.webbOffer.create({
        data: {
          id: offerId,
          productId: prod.id,
          code: `offer-${offerId}`,
          name: `ชุด ${setName} Full TGAT`,
          price: 179,
          payPrice: 197,
          status: 'DRAFT',
          requiredParts: partIds,
        }
      });
    }
    const binding = await webbPrisma.webbOfferSet.findUnique({
      where: { offerId_examSetId: { offerId: offer.id, examSetId: set.id } }
    });
    if (!binding) {
      await webbPrisma.webbOfferSet.create({
        data: {
          offerId: offer.id,
          examSetId: set.id,
          position: 1,
        }
      });
    }
  }
  console.log('TGAT seeded (4 sets, 8 offers)');

  // 4. SEED TPAT (12 sets, 12 offers)
  const tpatSubjectsSpecs = [
    {
      code: 'TPAT1',
      price: 249,
      payPrice: 274,
      sets: ['A', 'B', 'C', 'D'],
      parts: [
        { code: 'tpat1-1', title: 'TPAT1.1 เชาวน์ปัญญา (วิเคราะห์ข้อมูลและเงื่อนไข)', questionCount: 45, durationMinutes: 75, choiceCount: 4, scoreMaximum: 100 },
        { code: 'tpat1-2', title: 'TPAT1.2 จริยธรรมทางการแพทย์', questionCount: 60, durationMinutes: 60, choiceCount: 4, scoreMaximum: 100 },
        { code: 'tpat1-3', title: 'TPAT1.3 ความคิดเชื่อมโยง', questionCount: 20, durationMinutes: 60, choiceCount: 4, scoreMaximum: 100 },
      ]
    },
    {
      code: 'TPAT2',
      price: 179,
      payPrice: 197,
      sets: ['A', 'B'],
      parts: [
        { code: 'tpat2-1', title: 'TPAT2.1 ทัศนศิลป์', questionCount: 50, durationMinutes: 60, choiceCount: 4, scoreMaximum: 33.33 },
        { code: 'tpat2-2', title: 'TPAT2.2 ดนตรี', questionCount: 50, durationMinutes: 60, choiceCount: 4, scoreMaximum: 33.33 },
        { code: 'tpat2-3', title: 'TPAT2.3 นาฏศิลป์', questionCount: 50, durationMinutes: 60, choiceCount: 4, scoreMaximum: 33.34 },
      ]
    },
    {
      code: 'TPAT3',
      price: 179,
      payPrice: 197,
      sets: ['A', 'B'],
      parts: [
        { code: 'tpat3-1', title: 'TPAT3.1 การทดสอบความถนัดเชิงตัวเลขและมิติสัมพันธ์', questionCount: 30, durationMinutes: 60, choiceCount: 5, scoreMaximum: 40 },
        { code: 'tpat3-2', title: 'TPAT3.2 ความคิดเชิงวิทยาศาสตร์และเทคโนโลยี', questionCount: 40, durationMinutes: 90, choiceCount: 5, scoreMaximum: 60 },
      ]
    },
    {
      code: 'TPAT4',
      price: 179,
      payPrice: 197,
      sets: ['A', 'B'],
      parts: [
        { code: 'tpat4-1', title: 'TPAT4.1 ความรู้ทั่วไปและการรับรู้เชิงพื้นที่', questionCount: 40, durationMinutes: 90, choiceCount: 4, scoreMaximum: 50 },
        { code: 'tpat4-2', title: 'TPAT4.2 การออกแบบและการคิดสร้างสรรค์', questionCount: 30, durationMinutes: 90, choiceCount: 4, scoreMaximum: 50 },
      ]
    },
    {
      code: 'TPAT5',
      price: 179,
      payPrice: 197,
      sets: ['A', 'B'],
      parts: [
        { code: 'tpat5-1', title: 'TPAT5.1 ความรู้ทั่วไปในบริบทความเป็นครู', questionCount: 50, durationMinutes: 60, choiceCount: 4, scoreMaximum: 50 },
        { code: 'tpat5-2', title: 'TPAT5.2 สมรรถนะและจิตวิญญาณความเป็นครู', questionCount: 50, durationMinutes: 60, choiceCount: 4, scoreMaximum: 50 },
      ]
    },
  ];

  for (const subjSpec of tpatSubjectsSpecs) {
    const subject = await webbPrisma.webbSubject.findFirstOrThrow({
      where: { familyId: tpatFamily.id, code: subjSpec.code }
    });

    for (const setName of subjSpec.sets) {
      const setId = `${subjSpec.code.toLowerCase()}-${setName.toLowerCase()}`;
      let set = await webbPrisma.webbExamSet.findFirst({
        where: { subjectId: subject.id, name: setName }
      });
      if (!set) {
        set = await webbPrisma.webbExamSet.create({
          data: {
            id: setId,
            code: `set-${setId}`,
            name: setName,
            subjectId: subject.id,
            position: setName.charCodeAt(0) - 64,
          }
        });
      }

      // Parts
      const partIds: string[] = [];
      for (const p of subjSpec.parts) {
        let part = await webbPrisma.webbExamPart.findFirst({
          where: { examSetId: set.id, code: p.code }
        });
        if (!part) {
          part = await webbPrisma.webbExamPart.create({
            data: {
              id: `${set.id}-${p.code}`,
              examSetId: set.id,
              code: p.code,
              title: p.title,
              position: partIds.length + 1,
            }
          });
        }
        partIds.push(part.id);
        await webbPrisma.webbSystemSetting.upsert({
          where: { settingKey: `exam-part-settings:${set.id}:${part.id}` },
          create: {
            settingKey: `exam-part-settings:${set.id}:${part.id}`,
            updatedById: adminUser.id,
            value: {
              questionCount: p.questionCount,
              durationMinutes: p.durationMinutes,
              choiceCount: p.choiceCount,
              scoreMaximum: p.scoreMaximum,
              examFileName: '',
              answerFileName: '',
              contentStatus: 'Draft',
              answers: [],
            }
          },
          update: { updatedById: adminUser.id }
        });
      }

      // Offer
      const offerId = `${setId}-basic`;
      let offer = await webbPrisma.webbOffer.findUnique({ where: { id: offerId } });
      if (!offer) {
        const prodCode = `prod-${setId}`;
        let prod = await webbPrisma.webbProduct.findUnique({ where: { code: prodCode } });
        if (!prod) {
          prod = await webbPrisma.webbProduct.create({
            data: {
              id: prodCode,
              code: prodCode,
              name: `${subjSpec.code} แพ็กเกตชุด ${setName}`,
              isActive: true,
            }
          });
        }
        offer = await webbPrisma.webbOffer.create({
          data: {
            id: offerId,
            productId: prod.id,
            code: `offer-${offerId}`,
            name: `${subjSpec.code} แพ็กเกตชุด ${setName}`,
            price: subjSpec.price,
            payPrice: subjSpec.payPrice,
            status: 'DRAFT',
            requiredParts: partIds,
          }
        });
      }
      const binding = await webbPrisma.webbOfferSet.findUnique({
        where: { offerId_examSetId: { offerId: offer.id, examSetId: set.id } }
      });
      if (!binding) {
        await webbPrisma.webbOfferSet.create({
          data: {
            offerId: offer.id,
            examSetId: set.id,
            position: 1,
          }
        });
      }
    }
  }
  console.log('TPAT seeded (12 sets, 12 offers)');

  // 5. SEED A-LEVEL (16 subjects, 2 sets each = 32 sets, 32 offers)
  const alevelSubjects = await webbPrisma.webbSubject.findMany({
    where: { familyId: alevelFamily.id },
    orderBy: { position: 'asc' }
  });

  for (const subject of alevelSubjects) {
    for (const setName of ['A', 'B']) {
      const setId = `alevel-${subject.code.toLowerCase()}-${setName.toLowerCase()}`;
      let set = await webbPrisma.webbExamSet.findFirst({
        where: { subjectId: subject.id, name: setName }
      });
      if (!set) {
        set = await webbPrisma.webbExamSet.create({
          data: {
            id: setId,
            code: `set-${setId}`,
            name: setName,
            subjectId: subject.id,
            position: setName.charCodeAt(0) - 64,
          }
        });
      }

      // 1 part per set
      const partCode = `part-${setId}`;
      let part = await webbPrisma.webbExamPart.findFirst({
        where: { examSetId: set.id, code: partCode }
      });
      if (!part) {
        part = await webbPrisma.webbExamPart.create({
          data: {
            id: `${set.id}-${partCode}`,
            examSetId: set.id,
            code: partCode,
            title: subject.name,
            position: 1,
          }
        });
      }
      await webbPrisma.webbSystemSetting.upsert({
        where: { settingKey: `exam-part-settings:${set.id}:${part.id}` },
        create: {
          settingKey: `exam-part-settings:${set.id}:${part.id}`,
          updatedById: adminUser.id,
          value: {
            questionCount: 30,
            durationMinutes: 90,
            choiceCount: 5,
            scoreMaximum: 100,
            examFileName: '',
            answerFileName: '',
            contentStatus: 'Draft',
            answers: [],
          }
        },
        update: { updatedById: adminUser.id }
      });

      // Offer
      const offerId = `${setId}-basic`;
      let offer = await webbPrisma.webbOffer.findUnique({ where: { id: offerId } });
      if (!offer) {
        const prodCode = `prod-${setId}`;
        let prod = await webbPrisma.webbProduct.findUnique({ where: { code: prodCode } });
        if (!prod) {
          prod = await webbPrisma.webbProduct.create({
            data: {
              id: prodCode,
              code: prodCode,
              name: `${subject.name} ฉบับเดี่ยว (ชุด ${setName})`,
              isActive: true,
            }
          });
        }
        offer = await webbPrisma.webbOffer.create({
          data: {
            id: offerId,
            productId: prod.id,
            code: `offer-${offerId}`,
            name: `${subject.name} ฉบับเดี่ยว (ชุด ${setName})`,
            price: 179,
            payPrice: 197,
            status: 'DRAFT',
            requiredParts: [part.id],
          }
        });
      }
      const binding = await webbPrisma.webbOfferSet.findUnique({
        where: { offerId_examSetId: { offerId: offer.id, examSetId: set.id } }
      });
      if (!binding) {
        await webbPrisma.webbOfferSet.create({
          data: {
            offerId: offer.id,
            examSetId: set.id,
            position: 1,
          }
        });
      }
    }
  }
  console.log(`A-Level seeded (${alevelSubjects.length * 2} sets, ${alevelSubjects.length * 2} offers)`);

  // 6. SEED NETSAT (7 subjects, 2 sets each = 14 sets, 14 offers)
  const netsatSubjects = await webbPrisma.webbSubject.findMany({
    where: { familyId: netsatFamily.id },
    orderBy: { position: 'asc' }
  });

  for (const subject of netsatSubjects) {
    for (const setName of ['A', 'B']) {
      const setId = `netsat-${subject.code.toLowerCase()}-${setName.toLowerCase()}`;
      let set = await webbPrisma.webbExamSet.findFirst({
        where: { subjectId: subject.id, name: setName }
      });
      if (!set) {
        set = await webbPrisma.webbExamSet.create({
          data: {
            id: setId,
            code: `set-${setId}`,
            name: setName,
            subjectId: subject.id,
            position: setName.charCodeAt(0) - 64,
          }
        });
      }

      // 1 part per set
      const partCode = `part-${setId}`;
      let part = await webbPrisma.webbExamPart.findFirst({
        where: { examSetId: set.id, code: partCode }
      });
      if (!part) {
        part = await webbPrisma.webbExamPart.create({
          data: {
            id: `${set.id}-${partCode}`,
            examSetId: set.id,
            code: partCode,
            title: subject.name,
            position: 1,
          }
        });
      }
      await webbPrisma.webbSystemSetting.upsert({
        where: { settingKey: `exam-part-settings:${set.id}:${part.id}` },
        create: {
          settingKey: `exam-part-settings:${set.id}:${part.id}`,
          updatedById: adminUser.id,
          value: {
            questionCount: 40,
            durationMinutes: 90,
            choiceCount: 4,
            scoreMaximum: 100,
            examFileName: '',
            answerFileName: '',
            contentStatus: 'Draft',
            answers: [],
          }
        },
        update: { updatedById: adminUser.id }
      });

      // Offer
      const offerId = `${setId}-basic`;
      let offer = await webbPrisma.webbOffer.findUnique({ where: { id: offerId } });
      if (!offer) {
        const prodCode = `prod-${setId}`;
        let prod = await webbPrisma.webbProduct.findUnique({ where: { code: prodCode } });
        if (!prod) {
          prod = await webbPrisma.webbProduct.create({
            data: {
              id: prodCode,
              code: prodCode,
              name: `${subject.name} ฉบับเดี่ยว (ชุด ${setName})`,
              isActive: true,
            }
          });
        }
        offer = await webbPrisma.webbOffer.create({
          data: {
            id: offerId,
            productId: prod.id,
            code: `offer-${offerId}`,
            name: `${subject.name} ฉบับเดี่ยว (ชุด ${setName})`,
            price: 179,
            payPrice: 197,
            status: 'DRAFT',
            requiredParts: [part.id],
          }
        });
      }
      const binding = await webbPrisma.webbOfferSet.findUnique({
        where: { offerId_examSetId: { offerId: offer.id, examSetId: set.id } }
      });
      if (!binding) {
        await webbPrisma.webbOfferSet.create({
          data: {
            offerId: offer.id,
            examSetId: set.id,
            position: 1,
          }
        });
      }
    }
  }
  console.log(`NETSAT seeded (${netsatSubjects.length * 2} sets, ${netsatSubjects.length * 2} offers)`);

  const totalSets = await webbPrisma.webbExamSet.count();
  const totalOffers = await webbPrisma.webbOffer.count();
  const totalParts = await webbPrisma.webbExamPart.count();
  console.log('Seeding summary:', { totalSets, totalOffers, totalParts });
}

seed().catch(console.error).finally(() => process.exit(0));
