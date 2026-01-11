const apiKeyInput = document.getElementById('api-key-input');
const saveApiKeyBtn = document.getElementById('save-api-key');
const cityInput = document.getElementById('city-input');
const settingsBtn = document.getElementById('settings-btn');
const modalBackdrop = document.getElementById('api-modal');
const closeModalBtn = document.getElementById('close-modal');
const toggleVisibilityBtn = document.getElementById('toggle-visibility');

const currentCityName = document.getElementById('city-name');
const currentDate = document.getElementById('date');
const currentTemp = document.getElementById('temperature');
const currentDesc = document.getElementById('weather-desc');
const currentIcon = document.getElementById('main-icon');
const currentHumidity = document.getElementById('humidity');
const currentWind = document.getElementById('wind-speed');
const currentFeelsLike = document.getElementById('feels-like');
const forecastContainer = document.getElementById('forecast-container');
const backgroundGradient = document.querySelector('.background-gradient');

// Storage Key
const STORAGE_KEY = 'weather_app_api_key';
const LAST_CITY_KEY = 'weather_app_last_city';

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    // Check for API key
    const savedKey = localStorage.getItem(STORAGE_KEY);
    if (!savedKey) {
        showModal();
    } else {
        apiKeyInput.value = savedKey; // Pre-fill
        const lastCity = localStorage.getItem(LAST_CITY_KEY) || 'London'; // Default
        fetchWeather(lastCity);
    }

    // Set Date
    const today = new Date();
    const dateOptions = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    currentDate.textContent = today.toLocaleDateString('en-US', dateOptions);
});

// --- Event Listeners ---
saveApiKeyBtn.addEventListener('click', () => {
    const key = apiKeyInput.value.trim();
    if (key) {
        localStorage.setItem(STORAGE_KEY, key);
        hideModal();
        // If we have a city in search or default, fetch weather
        const cityToFetch = cityInput.value.trim() || localStorage.getItem(LAST_CITY_KEY) || 'London';
        fetchWeather(cityToFetch);
    } else {
        alert('Please enter a valid API Key.');
    }
});

settingsBtn.addEventListener('click', showModal);

closeModalBtn.addEventListener('click', () => {
    // Only close if we have a key already, otherwise keep it open or warn
    if (localStorage.getItem(STORAGE_KEY)) {
        hideModal();
    } else {
        alert('You need an API key to use this app.');
    }
});

toggleVisibilityBtn.addEventListener('click', () => {
    const type = apiKeyInput.getAttribute('type');
    apiKeyInput.setAttribute('type', type === 'password' ? 'text' : 'password');
    toggleVisibilityBtn.innerHTML = type === 'password' ? '<ion-icon name="eye-off-outline"></ion-icon>' : '<ion-icon name="eye-outline"></ion-icon>';
});

cityInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        const city = cityInput.value.trim();
        if (city) {
            fetchWeather(city);
            cityInput.blur();
        }
    }
});

// --- Functions ---

function showModal() {
    modalBackdrop.classList.add('active');
    // Pre-fill if exists
    apiKeyInput.value = localStorage.getItem(STORAGE_KEY) || '';
}

function hideModal() {
    modalBackdrop.classList.remove('active');
}

async function fetchWeather(city) {
    const apiKey = localStorage.getItem(STORAGE_KEY);
    if (!apiKey) {
        showModal();
        return;
    }

    try {
        // Fetch Current Weather
        const weatherUrl = `https://api.openweathermap.org/data/2.5/weather?q=${city}&units=metric&appid=${apiKey}`;
        const weatherResponse = await fetch(weatherUrl);

        if (!weatherResponse.ok) {
            if (weatherResponse.status === 401) {
                alert('Invalid API Key. Please check your settings.');
                showModal();
                return;
            }
            if (weatherResponse.status === 404) {
                alert('City not found. Please try again.');
                return;
            }
            throw new Error('Weather fetch failed');
        }

        const weatherData = await weatherResponse.json();
        updateCurrentWeather(weatherData);

        // Fetch Forecast (using coordinates from weather response for better accuracy/onecall if permitted, but standard 5day is safer for free keys)
        // Note: OneCall 3.0 requires separate subscription. We'll use the standard 5 day / 3 hour forecast.
        const forecastUrl = `https://api.openweathermap.org/data/2.5/forecast?lat=${weatherData.coord.lat}&lon=${weatherData.coord.lon}&units=metric&appid=${apiKey}`;
        const forecastResponse = await fetch(forecastUrl);

        if (forecastResponse.ok) {
            const forecastData = await forecastResponse.json();
            updateForecast(forecastData);
        }

        // Save successful city
        localStorage.setItem(LAST_CITY_KEY, city);

    } catch (error) {
        console.error('Error:', error);
        // alert('An unexpected error occurred.');
    }
}

function updateCurrentWeather(data) {
    currentCityName.textContent = `${data.name}, ${data.sys.country}`;
    currentTemp.innerHTML = `${Math.round(data.main.temp)}&deg;`;
    currentDesc.textContent = data.weather[0].description;
    currentHumidity.textContent = `${data.main.humidity}%`;
    currentWind.textContent = `${Math.round(data.wind.speed * 3.6)} km/h`; // m/s to km/h
    currentFeelsLike.innerHTML = `${Math.round(data.main.feels_like)}&deg;`;

    // Icon
    const iconCode = data.weather[0].icon;
    currentIcon.src = `https://openweathermap.org/img/wn/${iconCode}@2x.png`; // Using 4x for better quality if available, or 2x
    currentIcon.style.display = 'block';

    // Reset Animation
    const appContainer = document.querySelector('.app-container');
    appContainer.style.animation = 'none';
    appContainer.offsetHeight; /* trigger reflow */
    appContainer.style.animation = 'fadeInUp 0.6s ease-out';

    // Update Background based on weather
    updateBackground(data.weather[0].main);
}

function updateForecast(data) {
    forecastContainer.innerHTML = ''; // Clear previous

    // The API returns data every 3 hours. We want one per day.
    // Simple strategy: take the reading around noon (12:00:00) for the next few days.
    const dailyData = [];
    const usedDates = new Set();

    // Get today's date string to exclude it
    // const todayStr = new Date().toISOString().split('T')[0];

    data.list.forEach(item => {
        const dateObj = new Date(item.dt * 1000);
        const dateStr = dateObj.toLocaleDateString(); // e.g., "1/11/2026"
        const hours = dateObj.getHours();

        // Try to capture noon status, or if we haven't seen this date yet
        if (!usedDates.has(dateStr) && hours >= 12) {
            // Avoid adding *today* if it's already past noon, but usually user wants "future" days
            // Let's just limit to 5 entries
            if (dailyData.length < 5) {
                dailyData.push(item);
                usedDates.add(dateStr);
            }
        }
    });

    // Fallback if we didn't get 5 (e.g. late night query might miss noon for tomorrow if list starts after)
    // For simplicity, we stick to the filtered list.

    dailyData.forEach(day => {
        const dateObj = new Date(day.dt * 1000);
        const dayName = dateObj.toLocaleDateString('en-US', { weekday: 'short' });
        const iconCode = day.weather[0].icon;
        const temp = Math.round(day.main.temp);

        const el = document.createElement('div');
        el.className = 'forecast-item';
        el.innerHTML = `
            <div class="forecast-day">${dayName}</div>
            <div class="forecast-icon">
                <img src="https://openweathermap.org/img/wn/${iconCode}.png" alt="weather icon">
            </div>
            <div class="forecast-temp">${temp}&deg;</div>
        `;
        forecastContainer.appendChild(el);
    });
}

function updateBackground(weatherMain) {
    // linear-gradient(135deg, #0f2027, #203a43, #2c5364); // Default Dark

    let colors = [];

    switch (weatherMain.toLowerCase()) {
        case 'clear':
            colors = ['#2980b9', '#6dd5fa', '#ffffff']; // Sunny/Blue
            break;
        case 'clouds':
            colors = ['#304352', '#d7d2cc']; // Grey/Cloudy
            break;
        case 'rain':
        case 'drizzle':
            colors = ['#000000', '#434343']; // Dark/Rainy
            break;
        case 'thunderstorm':
            colors = ['#141E30', '#243B55']; // Dark Storm
            break;
        case 'snow':
            colors = ['#83a4d4', '#b6fbff']; // Ice Blue
            break;
        default:
            colors = ['#0f2027', '#203a43', '#2c5364'];
    }

    if (colors.length === 2) {
        backgroundGradient.style.background = `linear-gradient(135deg, ${colors[0]}, ${colors[1]})`;
    } else {
        backgroundGradient.style.background = `linear-gradient(135deg, ${colors[0]}, ${colors[1]}, ${colors[2]})`;
    }
}
