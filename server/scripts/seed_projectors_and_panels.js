const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function seedProjectorsAndPanels() {
    const schoolId = '00000001-0000-0000-0000-000000000001';
    const lab1Id = '0000000c-0000-0000-0000-000000000001';
    const lab2Id = '23e3b405-b70d-4404-830d-785198f36697';

    const itemsToSeed = [
        {
            schoolId,
            labId: lab1Id,
            itemNumber: 'CL1-PR-001',
            itemType: 'projector',
            brand: 'Epson',
            modelNo: 'EB-E01',
            status: 'active',
            specs: {
                lumens: 3300,
                resolution: 'XGA 1024x768',
                mount: 'Ceiling Mount',
                lampLife: '12,000 hrs (Eco)',
                connectivity: 'HDMI, VGA, USB-B'
            },
            imageUrl: '/lab-assets/models/epson-eb-e01.png'
        },
        {
            schoolId,
            labId: lab1Id,
            itemNumber: 'CL1-PN-001',
            itemType: 'interactive_panel',
            brand: 'Maxhub',
            modelNo: 'V6 Classic 75"',
            status: 'active',
            specs: {
                screenSize: '75 inch',
                resolution: '4K UHD 3840x2160',
                touchPoints: '20 Points Multi-Touch',
                glass: 'Anti-Glare Tempered Glass',
                os: 'Android 11 / Windows OPS',
                audio: 'Integrated Soundbar & 6-Mic Array'
            },
            imageUrl: '/lab-assets/models/maxhub-v6-75.png'
        },
        {
            schoolId,
            labId: lab2Id,
            itemNumber: 'CL2-PR-001',
            itemType: 'projector',
            brand: 'BenQ',
            modelNo: 'MX560',
            status: 'active',
            specs: {
                lumens: 4000,
                resolution: 'XGA 1024x768',
                mount: 'Ceiling Mount',
                contrastRatio: '20,000:1',
                connectivity: 'Dual HDMI, Dual VGA'
            },
            imageUrl: '/lab-assets/models/epson-eb-e01.png'
        },
        {
            schoolId,
            labId: lab2Id,
            itemNumber: 'CL2-PN-001',
            itemType: 'interactive_panel',
            brand: 'ViewSonic',
            modelNo: 'IFP7550 75"',
            status: 'active',
            specs: {
                screenSize: '75 inch',
                resolution: '4K UHD 3840x2160',
                touchPoints: '20 Points Multi-Touch',
                dualStylus: true,
                glass: 'Anti-Glare 7H Hardness',
                os: 'Android & Slot-in PC'
            },
            imageUrl: '/lab-assets/models/maxhub-v6-75.png'
        }
    ];

    console.log('Seeding projectors and interactive panels...');
    for (const item of itemsToSeed) {
        const existing = await prisma.labItem.findFirst({
            where: {
                schoolId: item.schoolId,
                itemNumber: item.itemNumber
            }
        });

        if (existing) {
            await prisma.labItem.update({
                where: { id: existing.id },
                data: item
            });
            console.log(`Updated existing item: ${item.itemNumber} (${item.brand} ${item.modelNo})`);
        } else {
            await prisma.labItem.create({
                data: item
            });
            console.log(`Created new item: ${item.itemNumber} (${item.brand} ${item.modelNo})`);
        }
    }

    console.log('Successfully seeded all projectors and interactive panels!');
}

seedProjectorsAndPanels()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
