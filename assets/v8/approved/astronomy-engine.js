
// JN-STEP-05-02-ASTRONOMY

globalThis.JNAstronomy = (() => {
  const fallback = {
    lat: 16.8661,
    lng: 96.1951,
    label: 'Yangon',
    zone: 'Asia/Yangon'
  };

  let location = fallback;

  try {
    const saved = JSON.parse(
      localStorage.getItem('jn-sky-location') || 'null'
    );

    if (
      saved &&
      Number.isFinite(saved.lat) &&
      Number.isFinite(saved.lng) &&
      Math.abs(saved.lat) <= 90 &&
      Math.abs(saved.lng) <= 180
    ) {
      location = saved;
    }
  } catch {}

  function useDeviceLocation() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Location unavailable'));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        position => {
          location = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            label: 'Device location',
            zone: Intl.DateTimeFormat()
              .resolvedOptions().timeZone
          };

          try {
            localStorage.setItem(
              'jn-sky-location',
              JSON.stringify(location)
            );
          } catch {}

          resolve(location);
        },
        reject,
        {
          enableHighAccuracy: false,
          timeout: 10000,
          maximumAge: 86400000
        }
      );
    });
  }

  function time(date, zone = location.zone) {
    if (!(date instanceof Date) ||
        !Number.isFinite(date.getTime())) {
      return '—';
    }

    return new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).format(date);
  }


  // JN-STEP-05-03-03-SYSTEM-LOCATION

  const cities = {
    'Asia/Yangon': [16.8661, 96.1951, 'Yangon'],
    'Asia/Rangoon': [16.8661, 96.1951, 'Yangon'],
    'Asia/Singapore': [1.3521, 103.8198, 'Singapore'],
    'Asia/Bangkok': [13.7563, 100.5018, 'Bangkok'],
    'Asia/Tokyo': [35.6762, 139.6503, 'Tokyo'],
    'Asia/Seoul': [37.5665, 126.9780, 'Seoul'],
    'Asia/Kuala_Lumpur': [3.1390, 101.6869, 'Kuala Lumpur'],
    'Asia/Jakarta': [-6.2088, 106.8456, 'Jakarta'],
    'Asia/Manila': [14.5995, 120.9842, 'Manila'],
    'Asia/Hong_Kong': [22.3193, 114.1694, 'Hong Kong'],
    'Asia/Shanghai': [31.2304, 121.4737, 'Shanghai'],
    'Asia/Kolkata': [22.5726, 88.3639, 'Kolkata'],
    'Asia/Calcutta': [22.5726, 88.3639, 'Kolkata'],
    'Asia/Dubai': [25.2048, 55.2708, 'Dubai'],
    'Europe/London': [51.5074, -0.1278, 'London'],
    'Europe/Paris': [48.8566, 2.3522, 'Paris'],
    'Europe/Berlin': [52.5200, 13.4050, 'Berlin'],
    'America/New_York': [40.7128, -74.0060, 'New York'],
    'America/Los_Angeles': [34.0522, -118.2437, 'Los Angeles'],
    'America/Toronto': [43.6532, -79.3832, 'Toronto'],
    'Australia/Sydney': [-33.8688, 151.2093, 'Sydney'],
    'Pacific/Auckland': [-36.8509, 174.7645, 'Auckland']
  };


  // JN-STEP-05-03-04-HYBRID

  const localCities = [
    [16.8661, 96.1951, 'Yangon'],
    [21.9588, 96.0891, 'Mandalay'],
    [19.7633, 96.0785, 'Naypyidaw'],
    [17.3367, 96.4797, 'Bago'],
    [16.4905, 97.6283, 'Mawlamyine'],
    [16.7792, 94.7321, 'Pathein'],
    [20.7881, 97.0349, 'Taunggyi'],
    [22.0350, 96.4568, 'Pyin Oo Lwin'],
    [21.1717, 94.8585, 'Bagan'],
    [22.1086, 95.1358, 'Monywa'],
    [25.3833, 97.4000, 'Myitkyina'],
    [20.1462, 94.9320, 'Magway'],
    [18.8246, 95.2229, 'Pyay'],
    [20.1462, 92.8984, 'Sittwe'],
    [14.0823, 98.1915, 'Dawei'],
    [12.4398, 98.6003, 'Myeik'],
    [16.8895, 97.6348, 'Hpa-An'],
    ...Object.values(cities)
  ];

  let deviceFix = null;
  let requestedZone = null;

  function nearestCity(lat, lng) {
    const rad = Math.PI / 180;

    function distance(city) {
      const a = Math.sin((city[0] - lat) * rad / 2);
      const b = Math.sin((city[1] - lng) * rad / 2);

      const h = a * a +
        Math.cos(lat * rad) *
        Math.cos(city[0] * rad) * b * b;

      return 12742 * Math.asin(
        Math.sqrt(Math.min(1, h))
      );
    }

    let nearest = null;
    let best = Infinity;

    for (const city of localCities) {
      const km = distance(city);

      if (km < best) {
        nearest = city;
        best = km;
      }
    }

    return nearest && best <= 30
      ? nearest[2]
      : 'Local area';
  }

  function requestSystemPosition(zone) {
    if (!navigator.geolocation ||
        requestedZone === zone) return;

    requestedZone = zone;

    navigator.geolocation.getCurrentPosition(
      position => {
        const currentZone = Intl.DateTimeFormat()
          .resolvedOptions().timeZone;

        if (currentZone !== zone) return;

        const lat = position.coords.latitude;
        const lng = position.coords.longitude;

        deviceFix = {
          lat,
          lng,
          zone,
          label: nearestCity(lat, lng),
          supported: true
        };

        window.dispatchEvent(
          new Event('jn-location-updated')
        );
      },
      () => {},
      {
        enableHighAccuracy: false,
        timeout: 8000,
        maximumAge: 300000
      }
    );
  }

  function syncSystemLocation() {
    const zone = Intl.DateTimeFormat()
      .resolvedOptions().timeZone;

    requestSystemPosition(zone);

    if (deviceFix && deviceFix.zone === zone) {
      location = deviceFix;
      return location;
    }

    const city = cities[zone];

    location = city ? {
      lat: city[0],
      lng: city[1],
      label: city[2],
      zone,
      supported: true
    } : {
      ...fallback,
      label: 'Local time',
      zone,
      supported: false
    };

    return location;
  }

  
  // JN-STEP-05-05-01-DAILY-CACHE

  const dailyCache = new Map();

  function getDailyEvents(date, lat, lng) {
    const zone = location.zone;

    const day = [
      date.getFullYear(),
      date.getMonth() + 1,
      date.getDate()
    ].join('-');

    const key = [
      zone, day, lat, lng
    ].join('|');

    if (dailyCache.has(key)) {
      return dailyCache.get(key);
    }

    const noon = new Date(date);
    noon.setHours(12, 0, 0, 0);

    const result = {
      times: SunCalc.getTimes(noon, lat, lng),
      moonTimes: SunCalc.getMoonTimes(noon, lat, lng)
    };

    dailyCache.set(key, result);

    while (dailyCache.size > 8) {
      dailyCache.delete(
        dailyCache.keys().next().value
      );
    }

    return result;
  }

function calculate(date = new Date()) {
    syncSystemLocation();
    const { lat, lng } = location;

    const sun = SunCalc.getPosition(date, lat, lng);
    const moon = SunCalc.getMoonPosition(date, lat, lng);
    const illumination = SunCalc.getMoonIllumination(date);

    const { times, moonTimes } = getDailyEvents(date, lat, lng);

    return {
      date,
      location: { ...location },
      sun,
      moon,
      illumination,
      times,
      moonTimes,
      sunAltitude: sun.altitude * 180 / Math.PI,
      moonAltitude: moon.altitude * 180 / Math.PI
    };
  }

  return {
    // JN-STEP-05-05-02-LUNAR-CACHE
    getCachedMoonTimes(date, lat, lng) {
      return getDailyEvents(date, lat, lng).moonTimes;
    },
    calculate,
    useDeviceLocation,
    time,
    getLocation: () => ({ ...location })
  };
})();
