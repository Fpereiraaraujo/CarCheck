package br.carcheck.backend;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * Tokens guardados num arquivo JSON (sem banco: é um serviço de teste local). Um token pertence a
 * uma instalação só: se outro id registrar o mesmo token, o antigo sai.
 */
@Component
public class DeviceRegistry {
  private final Map<String, Device> devices = new ConcurrentHashMap<>();
  private final Path file;
  private final JsonMapper json = JsonMapper.builder().build();

  public DeviceRegistry(CarCheckProperties props) throws IOException {
    this.file = Path.of(props.dataDir()).resolve("devices.json");
    if (Files.exists(file)) {
      for (Device d : json.readValue(file.toFile(), Device[].class))
        devices.put(d.installationId(), d);
    }
  }

  public synchronized Device upsert(Device device) {
    devices.values().removeIf(
        d -> d.token().equals(device.token()) && !d.installationId().equals(device.installationId()));
    devices.put(device.installationId(), device);
    save();
    return device;
  }

  public synchronized boolean remove(String installationId) {
    boolean removed = devices.remove(installationId) != null;
    if (removed) save();
    return removed;
  }

  public synchronized int removeTokens(List<String> tokens) {
    int before = devices.size();
    devices.values().removeIf(d -> tokens.contains(d.token()));
    if (devices.size() != before) save();
    return before - devices.size();
  }

  public Optional<Device> find(String installationId) {
    return Optional.ofNullable(devices.get(installationId));
  }

  public List<Device> withCategory(String category) {
    return devices.values().stream().filter(d -> d.categories().contains(category)).toList();
  }

  public int size() {
    return devices.size();
  }

  private void save() {
    try {
      Files.createDirectories(file.getParent());
      Path tmp = file.resolveSibling("devices.json.tmp");
      json.writeValue(tmp.toFile(), new ArrayList<>(devices.values()).toArray(new Device[0]));
      Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
    } catch (IOException e) {
      throw new IllegalStateException("Não foi possível salvar os tokens", e);
    }
  }

}
