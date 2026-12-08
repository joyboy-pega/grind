// 3. Check if Array Is Sorted
#include <iostream>
#include <vector>
using namespace std;

bool isSorted(const vector<int>& arr) {
    for (int i = 1; i < (int)arr.size(); i++) {
        if (arr[i] < arr[i - 1]) return false;
    }
    return true;
}

int main() {
    vector<int> arr = {1, 2, 3, 4, 5};
    cout << (isSorted(arr) ? "Sorted" : "Not Sorted") << "\n";
    return 0;
}
