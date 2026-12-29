/* =====================================================
   0Nova Player — Royalty-Free Demo Catalog
   Uses official open-license test streams (Blender Foundation / Mux HLS)
   No copyrighted IPTV channels included.
   ===================================================== */
(function (global) {
    'use strict';

    var SAMPLE_HLS = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';
    var BBB_MP4 = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4';
    var SINTEL_MP4 = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4';
    var TOS_MP4 = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4';
    var ED_MP4 = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4';
    var FOR_BIGGER_MP4 = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4';
    var FOR_ESCAPES_MP4 = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4';

    var DemoData = {
        getPlaylistObject: function () {
            return {
                id: 'demo_0nova',
                name: 'Demo Showcase',
                type: 'demo',
                code: 'DEMO',
                server: '',
                username: 'demo',
                password: ''
            };
        },

        getCatalog: function () {
            return {
                account: {
                    status: 'Demo',
                    expDate: null,
                    activeCons: '1',
                    maxCons: '1'
                },
                liveCategories: [
                    { id: 'news', name: 'أخبار وتقنية / Tech' },
                    { id: 'cinema', name: 'بث سينمائي / Cinema' },
                    { id: 'nature', name: 'طبيعة / Nature' }
                ],
                liveStreams: [
                    {
                        id: 'd_live_1',
                        type: 'live',
                        num: 1,
                        name: '0Nova HD Test Stream (HLS)',
                        categoryId: 'cinema',
                        image: 'assets/icon-117.png',
                        url: SAMPLE_HLS,
                        demoEpg: [
                            { title: 'Big Buck Bunny — Broadcast Test', start: '12:00', end: '13:00', desc: 'بث تجريبي بدقة عالية لاختبار المشغل.' },
                            { title: 'Open Cinema Showcase', start: '13:00', end: '14:00', desc: 'عرض متواصل لمحتوى مفتوح المصدر.' }
                        ]
                    },
                    {
                        id: 'd_live_2',
                        type: 'live',
                        num: 2,
                        name: 'Open Cinema Live HD',
                        categoryId: 'cinema',
                        image: 'assets/icon-117.png',
                        url: TOS_MP4,
                        demoEpg: [
                            { title: 'Tears of Steel (4K Remaster)', start: '12:00', end: '12:30', desc: 'فيلم خيال علمي قصير من مؤسسة Blender.' },
                            { title: 'Blender Studio Reel', start: '12:30', end: '13:00', desc: 'مقاطع رسوم متحركة ثلاثية الأبعاد.' }
                        ]
                    },
                    {
                        id: 'd_live_3',
                        type: 'live',
                        num: 3,
                        name: 'Nova Tech Feed 1',
                        categoryId: 'news',
                        image: 'assets/icon-117.png',
                        url: FOR_BIGGER_MP4,
                        demoEpg: [
                            { title: 'Tech Stream Live', start: '12:00', end: '13:00', desc: 'قناة تجريبية لاختبار سرعة التنقل بين القنوات.' }
                        ]
                    },
                    {
                        id: 'd_live_4',
                        type: 'live',
                        num: 4,
                        name: 'Nature Horizon HD',
                        categoryId: 'nature',
                        image: 'assets/icon-117.png',
                        url: FOR_ESCAPES_MP4,
                        demoEpg: [
                            { title: 'Wild Landscapes 1080p', start: '12:00', end: '13:30', desc: 'مشاهد طبيعية بدقة عالية.' }
                        ]
                    }
                ],
                movieCategories: [
                    { id: 'scifi', name: 'خيال علمي / Sci-Fi' },
                    { id: 'anim', name: 'رسوم متحركة / Animation' }
                ],
                movies: [
                    {
                        id: 'd_mov_1',
                        type: 'movie',
                        name: 'Big Buck Bunny',
                        categoryId: 'anim',
                        image: 'https://upload.wikimedia.org/wikipedia/commons/c/c5/Big_buck_bunny_poster_big.jpg',
                        url: BBB_MP4,
                        rating: '8.2',
                        year: '2008',
                        duration: '09:56',
                        genre: 'Animation, Comedy',
                        plot: 'A large and lovable rabbit deals with three tiny bullies in a bright, sunlit forest.',
                        ext: 'mp4'
                    },
                    {
                        id: 'd_mov_2',
                        type: 'movie',
                        name: 'Sintel',
                        categoryId: 'anim',
                        image: 'https://upload.wikimedia.org/wikipedia/commons/8/8f/Sintel_poster.jpg',
                        url: SINTEL_MP4,
                        rating: '8.5',
                        year: '2010',
                        duration: '14:48',
                        genre: 'Fantasy, Animation',
                        plot: 'A lonely young woman searches across harsh landscapes for a baby dragon she once befriended.',
                        ext: 'mp4'
                    },
                    {
                        id: 'd_mov_3',
                        type: 'movie',
                        name: 'Tears of Steel',
                        categoryId: 'scifi',
                        image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e1/Tears_of_Steel_poster.jpg/440px-Tears_of_Steel_poster.jpg',
                        url: TOS_MP4,
                        rating: '7.8',
                        year: '2012',
                        duration: '12:14',
                        genre: 'Sci-Fi, Action',
                        plot: 'In a futuristic Amsterdam, scientists and warriors unite to save the world from destructive robots.',
                        ext: 'mp4'
                    },
                    {
                        id: 'd_mov_4',
                        type: 'movie',
                        name: 'Elephants Dream',
                        categoryId: 'scifi',
                        image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e8/Elephants_Dream_s5_both.jpg/440px-Elephants_Dream_s5_both.jpg',
                        url: ED_MP4,
                        rating: '7.4',
                        year: '2006',
                        duration: '10:54',
                        genre: 'Sci-Fi, Drama',
                        plot: 'Two companions navigate a surreal, towering mechanical world full of shifting wonders.',
                        ext: 'mp4'
                    }
                ],
                seriesCategories: [
                    { id: 'anthology', name: 'مختارات / Open Anthology' }
                ],
                series: [
                    {
                        id: 'd_ser_1',
                        type: 'series',
                        name: 'Blender Open Movies',
                        categoryId: 'anthology',
                        image: 'https://upload.wikimedia.org/wikipedia/commons/8/8f/Sintel_poster.jpg',
                        rating: '8.8',
                        year: '2006–2012',
                        genre: 'Animation, Sci-Fi',
                        plot: 'مجموعة الأفلام المفتوحة الشهيرة لاستعراض ميزة المواسم والحلقات والتشغيل التلقائي للحلقة التالية.'
                    }
                ]
            };
        },

        getSeriesDetail: function (seriesId) {
            return {
                info: {
                    name: 'Blender Open Movies',
                    plot: 'مجموعة مختارة من الأفلام القصيرة المفتوحة المصدر لاستعراض نظام المواسم والحلقات ومتابعة المشاهدة.'
                },
                seasons: [
                    {
                        seasonNum: 1,
                        episodes: [
                            { id: 'd_ep_1', seasonNum: 1, episodeNum: 1, title: 'Elephants Dream', duration: '10:54', image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e8/Elephants_Dream_s5_both.jpg/440px-Elephants_Dream_s5_both.jpg', plot: 'Two travelers inside a giant machine.', url: ED_MP4, ext: 'mp4' },
                            { id: 'd_ep_2', seasonNum: 1, episodeNum: 2, title: 'Big Buck Bunny', duration: '09:56', image: 'https://upload.wikimedia.org/wikipedia/commons/c/c5/Big_buck_bunny_poster_big.jpg', plot: 'A peaceful morning interrupted by mischievous rodents.', url: BBB_MP4, ext: 'mp4' }
                        ]
                    },
                    {
                        seasonNum: 2,
                        episodes: [
                            { id: 'd_ep_3', seasonNum: 2, episodeNum: 1, title: 'Sintel', duration: '14:48', image: 'https://upload.wikimedia.org/wikipedia/commons/8/8f/Sintel_poster.jpg', plot: 'A quest to reunite with a lost dragon.', url: SINTEL_MP4, ext: 'mp4' },
                            { id: 'd_ep_4', seasonNum: 2, episodeNum: 2, title: 'Tears of Steel', duration: '12:14', image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e1/Tears_of_Steel_poster.jpg/440px-Tears_of_Steel_poster.jpg', plot: 'A final stand inside the Oude Kerk.', url: TOS_MP4, ext: 'mp4' }
                        ]
                    }
                ]
            };
        }
    };

    global.DemoData = DemoData;
})(window);
