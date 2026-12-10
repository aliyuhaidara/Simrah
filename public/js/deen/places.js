// v1.23 My Deen: every Nigerian state capital (and a few big cities), so prayer times work without asking for the
// phone's location. A learner can still use their exact location instead.
export const PLACES = [
  ["Abia", "Umuahia", 5.5263, 7.4896], ["Adamawa", "Yola", 9.2035, 12.4954], ["Akwa Ibom", "Uyo", 5.0377, 7.9128],
  ["Anambra", "Awka", 6.2104, 7.0741], ["Bauchi", "Bauchi", 10.3158, 9.8442], ["Bayelsa", "Yenagoa", 4.9247, 6.2676],
  ["Benue", "Makurdi", 7.7337, 8.5214], ["Borno", "Maiduguri", 11.8311, 13.151], ["Cross River", "Calabar", 4.9757, 8.3417],
  ["Delta", "Asaba", 6.198, 6.7319], ["Ebonyi", "Abakaliki", 6.3249, 8.1137], ["Edo", "Benin City", 6.335, 5.6037],
  ["Ekiti", "Ado-Ekiti", 7.6211, 5.2214], ["Enugu", "Enugu", 6.4584, 7.5464], ["FCT", "Abuja", 9.0765, 7.3986],
  ["Gombe", "Gombe", 10.2897, 11.1673], ["Imo", "Owerri", 5.4836, 7.0333], ["Jigawa", "Dutse", 11.7562, 9.3388],
  ["Kaduna", "Kaduna", 10.5105, 7.4165], ["Kaduna", "Zaria", 11.0855, 7.7199], ["Kano", "Kano", 12.0022, 8.592],
  ["Katsina", "Katsina", 12.9908, 7.6018], ["Kebbi", "Birnin Kebbi", 12.4539, 4.1975], ["Kogi", "Lokoja", 7.8023, 6.7333],
  ["Kwara", "Ilorin", 8.4966, 4.5421], ["Lagos", "Lagos", 6.5244, 3.3792], ["Nasarawa", "Lafia", 8.4939, 8.5156],
  ["Niger", "Minna", 9.6139, 6.5569], ["Ogun", "Abeokuta", 7.1475, 3.3619], ["Ondo", "Akure", 7.2571, 5.2058],
  ["Osun", "Osogbo", 7.7827, 4.5418], ["Oyo", "Ibadan", 7.3775, 3.947], ["Plateau", "Jos", 9.8965, 8.8583],
  ["Rivers", "Port Harcourt", 4.8156, 7.0498], ["Sokoto", "Sokoto", 13.0059, 5.2476], ["Taraba", "Jalingo", 8.8937, 11.3596],
  ["Yobe", "Damaturu", 11.747, 11.9608], ["Yobe", "Potiskum", 11.7128, 11.0780], ["Zamfara", "Gusau", 12.1628, 6.6614],
].map(([state, city, lat, lng]) => ({ id: city.toLowerCase().replace(/[^a-z]+/g, "-"), state, city, lat, lng, zone: "Africa/Lagos", label: state === city || state === "FCT" ? `${city}${state === "FCT" ? " (FCT)" : ""}` : `${city}, ${state}` }));
export const DEFAULT_PLACE = "kano";
export const placeById = (id) => PLACES.find((p) => p.id === id) || null;
